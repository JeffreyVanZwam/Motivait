/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const settings = app.settings()
  settings.meta.appName = 'Motivait'
  app.save(settings)
}, (app) => {
  const settings = app.settings()
  settings.meta.appName = 'Linde'
  app.save(settings)
})
