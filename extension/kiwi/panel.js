const app = document.getElementById("app");
app.addEventListener("load", () => document.getElementById("loading").remove(), { once: true });
window.addEventListener("message", (e) => {
  if (e.source === parent && e.data && e.data.type === "bacbo-reload") app.src = app.src;
});
