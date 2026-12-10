/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  for (const name of ['kanban_columns', 'kanban_cards']) {
    const collection = app.findCollectionByNameOrId(name)
    const field = collection.fields.getByName('position')
    if (!field) continue
    field.min = 0
    app.save(collection)
  }
}, (app) => {
  for (const name of ['kanban_columns', 'kanban_cards']) {
    const collection = app.findCollectionByNameOrId(name)
    const field = collection.fields.getByName('position')
    if (!field) continue
    field.min = null
    app.save(collection)
  }
})
