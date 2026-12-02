const pending = new Map();
window.finkartReply = ({ id, data, error, status }) => {
  const request = pending.get(id);
  if (!request) return;
  clearTimeout(request.timeout);
  pending.delete(id);
  if (error) request.reject(Object.assign(new Error(error), { response: { status, data: { message: error } } }));
  else request.resolve(data);
};
export const nativeAvailable = () => !!window.ReactNativeWebView;
export function nativeRequest(path, method = 'GET', body) {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error('Request timed out. Try again.')); }, 65000);
    pending.set(id, { resolve, reject, timeout });
    window.ReactNativeWebView.postMessage(JSON.stringify({ id, path, method, body, owner: (() => { try { return JSON.parse(atob(localStorage.getItem("token").split(".")[1])).id; } catch { return null; } })() }));
  });
}
