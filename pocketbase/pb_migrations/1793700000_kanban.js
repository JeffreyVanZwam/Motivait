/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const brands = app.findCollectionByNameOrId('brands')
  const own = 'user = @request.auth.id'
  const locked = `${own} && @request.body.user:isset = false && @request.body.brand:isset = false`

  if (!collection(app, 'kanban_columns')) {
    app.save(new Collection({
      type: 'base',
      name: 'kanban_columns',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: locked,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        { name: 'key', type: 'text', required: true, max: 20 },
        { name: 'title', type: 'text', required: true, max: 80 },
        { name: 'position', type: 'number', required: true, onlyInt: true, min: 0 },
        ...stamps(),
      ],
      indexes: [
        'CREATE INDEX idx_kanban_columns_brand ON kanban_columns (brand, position)',
      ],
    }))
  }

  const columns = app.findCollectionByNameOrId('kanban_columns')
  if (!collection(app, 'kanban_cards')) {
    app.save(new Collection({
      type: 'base',
      name: 'kanban_cards',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: locked,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        relation('column', columns.id, true, true),
        { name: 'title', type: 'text', required: true, max: 160 },
        { name: 'body', type: 'text', max: 2000 },
        { name: 'position', type: 'number', required: true, onlyInt: true, min: 0 },
        ...stamps(),
      ],
      indexes: [
        'CREATE INDEX idx_kanban_cards_column ON kanban_cards (column, position)',
      ],
    }))
  }
}, (app) => {
  for (const name of ['kanban_cards', 'kanban_columns']) {
    const existing = collection(app, name)
    if (existing) app.delete(existing)
  }
})

function collection(app, name) {
  try {
    return app.findCollectionByNameOrId(name)
  }
  catch {
    return null
  }
}

function stamps() {
  return [
    { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
    { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
  ]
}

function relation(name, collectionId, required, cascade, max = 1) {
  return {
    name,
    type: 'relation',
    required,
    collectionId,
    maxSelect: max,
    cascadeDelete: cascade,
  }
}
