const CONNECTION_HELP = '请确认手机与电脑连接同一 Wi-Fi、电脑服务正在运行，并使用原安装地址后重试。';
const WAITING = '新版本已下载，请保存当前输入后关闭所有轻记页面和主屏幕窗口，再重新打开；账本不会被清除。';
const ACTIVATED = '新版本已启用。请先保存当前输入，再点击“重新载入新版”；账本不会被清除。';

/** Manages application resources only. It never reloads or accesses ledger data. */
export function createUpdateManager({serviceWorker, secure = true, onChange = () => {}, timeoutMs = 12000, hosted = false} = {}) {
  let registration = null;
  let initialWorker = serviceWorker?.controller || null;
  let lastWorker = null;
  let sequence = 0;
  let started = false;
  const registrations = new WeakSet();
  const workers = new WeakMap();
  const listeners = new Set();
  const state = {busy: false, ready: false, offlineReady: initialWorker?.state === 'activated', message: '尚未检查应用更新。'};
  const snapshot = () => ({...state});
  const emit = patch => {Object.assign(state, patch); onChange(snapshot());};
  const signal = () => {for (const listener of [...listeners]) listener();};
  const failure = text => text + (hosted ? '请检查网络连接，稍后从原安装地址重试。请保留主屏幕图标和网站数据。' : CONNECTION_HELP);
  const waitingMessage = worker => workers.get(worker)?.isUpdate ? WAITING : '离线资源已下载，请保存当前输入后关闭所有轻记页面和主屏幕窗口，再重新打开。';

  function observe(worker, candidate = false) {
    if (!worker) return;
    if (!initialWorker) initialWorker = worker;
    let info = workers.get(worker);
    if (!info) {
      info = {isUpdate: worker !== initialWorker, lastState: null, wasActive: worker.state === 'activated'};
      workers.set(worker, info);
      worker.addEventListener('statechange', () => {
        inspectWorker(worker);
        signal();
      });
    }
    if (candidate && lastWorker?.worker !== worker) lastWorker = {worker, sequence: ++sequence};
    inspectWorker(worker);
  }

  function inspectWorker(worker) {
    const info = workers.get(worker);
    if (!info || info.lastState === worker.state) return;
    info.lastState = worker.state;
    switch (worker.state) {
      case 'installing':
        emit({message: info.isUpdate ? '正在下载新版本，请稍候。' : '正在缓存离线资源，请稍候。'});
        break;
      case 'installed':
        emit({message: info.isUpdate ? WAITING : '离线资源已下载，正在启用。'});
        break;
      case 'activating':
        emit({message: info.isUpdate ? '新版本正在启用，请稍候。' : '正在启用离线资源，请稍候。'});
        break;
      case 'activated':
        info.wasActive = true;
        emit({offlineReady: true, ...(info.isUpdate ? {ready: true, message: ACTIVATED} : {message: state.ready ? ACTIVATED : '离线资源已就绪。'})});
        break;
      case 'redundant':
        if (!info.wasActive) emit({message: failure('离线资源安装失败，未确认更新成功。')});
        break;
    }
  }

  function attach(value) {
    if (!value) throw new Error('missing-registration');
    registration = value;
    if (!initialWorker) initialWorker = value.active || value.waiting || value.installing || null;
    if (!registrations.has(value)) {
      registrations.add(value);
      value.addEventListener('updatefound', () => {
        if (registration !== value) return;
        observe(value.installing, true);
        signal();
      });
    }
    observe(value.active);
    observe(value.installing, true);
    observe(value.waiting, true);
  }

  serviceWorker?.addEventListener?.('controllerchange', () => {
    const controller = serviceWorker.controller;
    if (!controller) return;
    if (!initialWorker) initialWorker = controller;
    observe(controller);
    if (controller !== initialWorker) emit({ready: true, offlineReady: true, message: ACTIVATED});
    else if (controller.state === 'activated') emit({offlineReady: true});
    signal();
  });

  function candidate(after) {
    return registration?.installing || registration?.waiting ||
      (lastWorker && lastWorker.sequence > after ? lastWorker.worker : null) ||
      (registration?.active?.state === 'activating' ? registration.active : null);
  }

  async function settle(context, after) {
    for (;;) {
      const worker = candidate(after);
      if (worker) {
        observe(worker, true);
        if (worker.state === 'redundant') throw new Error('installation-failed');
        if (worker.state === 'activated') return;
        if (worker.state === 'installed' && (workers.get(worker)?.isUpdate || registration.waiting === worker)) {
          emit({message: waitingMessage(worker)});
          return;
        }
      } else if (registration?.active?.state === 'activated') {
        observe(registration.active);
        return;
      } else if (serviceWorker.controller?.state === 'activated') {
        observe(serviceWorker.controller);
        emit({offlineReady: true});
        return;
      }
      await context.wait();
    }
  }

  async function run(check) {
    if (state.busy || (!check && started)) {emit({}); return snapshot();}
    emit({busy: true, message: check ? '正在检查更新，请稍候。' : '正在准备离线资源，请稍候。'});
    if (!secure || !serviceWorker?.register) {
      emit({busy: false, message: !secure ? '当前地址无法启用离线更新，请使用可信 HTTPS 或本机 localhost，并回到原安装地址。' : '当前浏览器不支持离线更新，请使用支持 Service Worker 的浏览器。'});
      return snapshot();
    }
    let timer;
    let closed = false;
    const cleanup = new Set();
    const limit = Number.isFinite(timeoutMs) && timeoutMs > 0 ? Math.min(timeoutMs, 12000) : 12000;
    const timeout = new Promise((_, reject) => {timer = setTimeout(() => reject(new Error('timeout')), limit);});
    const step = async promise => {
      const value = await Promise.race([promise, timeout]);
      if (closed) throw new Error('expired');
      return value;
    };
    const context = {wait: () => step(new Promise(resolve => {
      const wake = () => {listeners.delete(wake); cleanup.delete(wake); resolve();};
      listeners.add(wake);
      cleanup.add(wake);
    }))};
    const after = sequence;
    try {
      if (!registration) {
        const existing = check && serviceWorker.getRegistration ? await step(serviceWorker.getRegistration()) : null;
        attach(existing || await step(serviceWorker.register('./sw.js', {updateViaCache: 'none'})));
      } else attach(registration);
      // Listeners and existing workers are inspected before observing .ready.
      if (!registration.active && !registration.installing && !registration.waiting && !serviceWorker.controller) {
        attach(await step(serviceWorker.ready));
      }
      if (check && !registration.installing && !registration.waiting) {
        await step(registration.update());
        attach(registration);
      }
      await settle(context, after);
      started = true;
      if (state.ready) emit({message: ACTIVATED});
      else if (registration.waiting) emit({message: waitingMessage(registration.waiting)});
      else if (candidate(after)?.state === 'installed') emit({message: waitingMessage(candidate(after))});
      else emit({message: check ? '检查完成，当前没有可用的新版本。' : '离线资源已就绪。'});
    } catch (error) {
      emit({message: failure(error?.message === 'timeout' ? '检查或安装更新超时，尚未确认更新成功。' : '检查或安装更新失败，尚未确认更新成功。')});
    } finally {
      closed = true;
      clearTimeout(timer);
      for (const listener of cleanup) listeners.delete(listener);
      emit({busy: false});
    }
    return snapshot();
  }

  return {start: () => run(false), check: () => run(true), get status() {return snapshot();}};
}
