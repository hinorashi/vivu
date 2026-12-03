const appVersion = import.meta.env.VITE_APP_VERSION;

document.querySelectorAll('[data-app-version]').forEach(element => {
  element.textContent = appVersion;
});
