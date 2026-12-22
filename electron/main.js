// SRK ECC — Windows 11 desktop app (Electron). The app itself lives in ../www.
const { app, BrowserWindow, ipcMain, shell, Menu, dialog, protocol, net } = require("electron");
const path = require("path");
const fs = require("fs");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
app.setAppUserModelId("com.shazverse.srkecc");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".png": "image/png", ".json": "application/json", ".svg": "image/svg+xml" };
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1200, height: 860, minWidth: 380, minHeight: 560,
    backgroundColor: "#0b3b2e", title: "SRK ECC",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.loadURL("app://srk/index.html");
}

async function saveFile({ name, base64 }) {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("documents"), name) });
  if (r.canceled || !r.filePath) return {};
  fs.writeFileSync(r.filePath, Buffer.from(base64, "base64"));
  return { path: r.filePath };
}

async function pdf({ name, html }) {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath("documents"), name), filters: [{ name: "PDF", extensions: ["pdf"] }] });
  if (r.canceled || !r.filePath) return {};
  const tmp = path.join(app.getPath("temp"), "srk-ecc-print.html");
  fs.writeFileSync(tmp, html, "utf8");
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  try {
    await w.loadFile(tmp);
    const buf = await w.webContents.printToPDF({ pageSize: "A4", printBackground: true });
    fs.writeFileSync(r.filePath, buf);
    shell.openPath(r.filePath);
    return { path: r.filePath };
  } finally { w.destroy(); try { fs.unlinkSync(tmp); } catch (e) { /* gone */ } }
}

ipcMain.handle("srk-native", async (_e, fn, args) => {
  try {
    if (fn === "saveFile") return await saveFile(args);
    if (fn === "pdf") return await pdf(args);
    if (fn === "openUrl") { if (/^https?:/.test(args.url)) shell.openExternal(args.url); return {}; }
    return { error: "Unknown call " + fn };
  } catch (e) { return { error: String(e.message || e) }; }
});

app.whenReady().then(() => {
  const root = path.join(__dirname, "..", "www");
  protocol.handle("app", async (req) => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, "") || "index.html";
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root) || !fs.existsSync(file)) return new Response("Not found", { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" } });
  });
  createWindow();
});
app.on("window-all-closed", () => app.quit());
