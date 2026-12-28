const mount = document.getElementById("openai-connection");
if (mount) {
  mount.className = "editor-form";
  mount.innerHTML = `<h2>OpenAI connection</h2>
    <p>Approve the text of each request before using OpenAI for a reply or a demo.</p>
    <p class="feedback" role="status"></p>
    <form hidden><label>OpenAI API key<input type="password" autocomplete="off" required maxlength="512" placeholder="Enter API key"></label>
    <div class="actions"><button type="submit" class="button primary">Save connection</button><button type="button" class="button outline" data-cancel>Cancel</button></div></form>
    <div class="actions"><button type="button" class="button outline" data-edit hidden>Connect OpenAI</button>
    <button type="button" class="text-button" data-remove hidden>Disconnect</button></div>`;
  const form = mount.querySelector("form");
  const key = mount.querySelector("input");
  const edit = mount.querySelector("[data-edit]");
  const remove = mount.querySelector("[data-remove]");
  const status = mount.querySelector('[role="status"]');
  let connected = false;
  function show(message) {
    form.reset();
    form.hidden = true;
    edit.hidden = false;
    remove.hidden = !connected;
    edit.textContent = connected ? "Replace key" : "Connect OpenAI";
    status.textContent = message || (connected ? "A key is configured on this workstation." : "OpenAI is disconnected.");
  }
  async function request(method, payload) {
    try {
      const response = await fetch("/api/connection/openai", {method, headers: payload ? {"Content-Type":"application/json"} : {}, body: payload ? JSON.stringify(payload) : undefined});
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not update the connection.");
      connected = data.configured;
      show();
    } catch (error) { status.textContent = error.message; }
  }
  edit.onclick = () => { form.hidden = false; edit.hidden = remove.hidden = true; key.focus(); };
  mount.querySelector("[data-cancel]").onclick = () => show();
  form.onsubmit = async event => {
    event.preventDefault(); const button = form.querySelector("button"); button.disabled = true;
    try { await request("POST", {key:key.value.trim()}); } finally { button.disabled = false; }
  };
  remove.onclick = async () => {
    if (!window.confirm("Disconnect OpenAI on this workstation? New coaching requests and builds will need a key.")) return;
    remove.disabled = true;
    try { await request("DELETE"); } finally { remove.disabled = false; }
  };
  function refresh() { if (location.hash === "#setup" && form.hidden) void request("GET"); }
  window.addEventListener("hashchange", refresh);
  refresh();
}
