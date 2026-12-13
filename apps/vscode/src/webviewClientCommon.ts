export function renderWebviewClientCommonScript(): string {
  return `
    window.SkillBridgeWebview = window.SkillBridgeWebview || (() => {
      function createStatusController(statusId = "statusLine") {
        return {
          set(message, tone) {
            const el = document.getElementById(statusId);
            if (!el) return;
            el.textContent = message || "Ready";
            el.className = "sb-status-bar " + (tone || "info");
          }
        };
      }
      function setBusy(root, busy) {
        const scope = root && root !== document ? root : document.documentElement;
        scope.dataset.sbBusy = String(busy);
        scope.setAttribute("aria-busy", String(busy));
        scope.querySelectorAll("button,input,textarea,select").forEach((item) => {
          if (busy && !item.disabled) {
            item.dataset.sbLocked = "true";
            item.disabled = true;
          } else if (!busy && item.dataset.sbLocked === "true") {
            delete item.dataset.sbLocked;
            item.disabled = false;
          }
        });
      }
      function postOnceWhileBusy(vscode, message, options) {
        const root = options?.root || document.documentElement;
        const scope = root === document ? document.documentElement : root;
        if (scope.dataset.sbBusy === "true") return false;
        setBusy(scope, true);
        try {
          vscode.postMessage(message);
          return true;
        } catch (error) {
          setBusy(scope, false);
          throw error;
        }
      }
      function reportClientError(vscode, error) {
        const message = error && typeof error === "object" && "message" in error ? String(error.message) : String(error);
        try { vscode.postMessage({ type: "clientError", payload: { message } }); } catch { /* ignore reporting failures */ }
      }
      function bindLayoutDensity(root) {
        const el = typeof root === "string" ? document.querySelector(root) : root;
        if (!(el instanceof HTMLElement)) return { disconnect() {} };
        function sync() {
          const width = el.clientWidth;
          const height = el.clientHeight;
          el.dataset.width = width >= 960 ? "wide" : width >= 640 ? "medium" : "narrow";
          el.dataset.height = height >= 820 ? "tall" : height >= 560 ? "regular" : height >= 420 ? "short" : "tiny";
        }
        sync();
        if (typeof ResizeObserver === "function") {
          const observer = new ResizeObserver(sync);
          observer.observe(el);
          return { disconnect() { observer.disconnect(); } };
        }
        window.addEventListener("resize", sync);
        return { disconnect() { window.removeEventListener("resize", sync); } };
      }
      return { createStatusController, setBusy, postOnceWhileBusy, reportClientError, bindLayoutDensity };
    })();
    if (typeof document !== "undefined") {
      window.SkillBridgeWebview?.bindLayoutDensity?.(document.querySelector(".sb-root"));
    }
  `;
}
