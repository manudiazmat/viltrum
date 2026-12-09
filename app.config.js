// Extends app.json. VILTRUM_BASE_URL sets the sub-path of the web build
// (GitHub Pages serves a project at https://<usuario>.github.io/<repositorio>/).
module.exports = ({ config }) => {
  const base = process.env.VILTRUM_BASE_URL;
  if (!base) return config;
  return { ...config, experiments: { ...config.experiments, baseUrl: base } };
};
