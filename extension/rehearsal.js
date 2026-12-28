import {showcase} from "./showcase.js";
const api=globalThis.browser || globalThis.chrome;
const key=location.hash.slice(1);
if(/^rehearsal-[a-f0-9-]{36}$/.test(key)){
  const spec=(await api.storage.session.get(key))[key];
  await api.storage.session.remove(key);
  history.replaceState(null,"",location.pathname);
  if(spec){
    document.title=spec.title+" · Sample preview";
    document.querySelector("main").replaceChildren(showcase(spec));
  }
}
