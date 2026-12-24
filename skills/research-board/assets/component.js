// This bootstrap runs only inside a sandboxed, opaque-origin srcdoc frame.
(() => {
  'use strict';
  if (self === parent || self.origin !== 'null') return;
  addEventListener('message', function start(event) {
    if (event.source !== parent || event.data?.kind !== 'rb:init' || !event.ports[0]) return;
    removeEventListener('message', start);
    const port = event.ports[0], b = event.data.block, root = document.getElementById('root');
    const subscriptions = new Map();
    let failed = false;
    function fail(error) {
      if (failed) return;
      failed = true;
      port.postMessage({kind:'error', text:String(error?.message || error || '脚本错误').slice(0,480)});
    }
    addEventListener('error', e => {e.preventDefault(); fail(e.message);});
    addEventListener('unhandledrejection', e => {e.preventDefault(); fail(e.reason);});
    addEventListener('securitypolicyviolation', e => {
      if (e.effectiveDirective.startsWith('script-src')) fail('仅可执行报告打包时授权的脚本，请将事件放在 js 中。');
    });
    addEventListener('keydown', e => {
      if (!e.defaultPrevented && e.key === 'Escape') port.postMessage({kind:'dismiss'});
    });
    const topic = /^[a-zA-Z0-9_.:-]{1,64}$/;
    function checkEvent(name) {
      if (!b.channel) throw Error('联动需要为组件指定 channel');
      if (typeof name !== 'string' || !topic.test(name)) throw Error('无效的事件名');
    }
    port.onmessage = ({data: m}) => {
      if (m.kind !== 'event') return;
      for (const callback of subscriptions.get(m.name) || []) callback(JSON.parse(m.json), m.from);
    };
    const api = Object.freeze({
      root, id:b.id, title:b.title, data:b.data, echarts:window.echarts,
      on(name, callback) {
        checkEvent(name);
        if (typeof callback !== 'function') throw TypeError('on 需要回调');
        if (!subscriptions.has(name)) subscriptions.set(name, new Set());
        const listeners = subscriptions.get(name);
        listeners.add(callback);
        return () => listeners.delete(callback);
      },
      emit(name, value, {retain=false}={}) {
        checkEvent(name);
        const json = JSON.stringify(value);
        if (!json || json.length > 16384) throw Error('联动数据必须为 16384 字符以内的 JSON');
        port.postMessage({kind:'event',name,json,retain});
      },
      onResize(callback) {
        const ro = new ResizeObserver(() => callback(root.clientWidth, root.clientHeight));
        ro.observe(root);
        return () => ro.disconnect();
      },
      setHeight(px) {
        if (!Number.isFinite(px)) throw TypeError('组件高度需要像素数');
        port.postMessage({kind:'height',px:Math.round(px)});
      }
    });
    try {
      Object.defineProperty(window,'board',{value:api});
      const styles = document.createElement('style');
      styles.textContent = b.css || '';
      document.head.append(styles);
      // Deliberately interpret markup only here, never in the outer report.
      root.innerHTML = b.html || '';
      const program = document.createElement('script');
      program.textContent = b.js;
      document.body.append(program);
      if (!failed) port.postMessage({kind:'ready'});
    } catch (error) { fail(error); }
  });
})();
