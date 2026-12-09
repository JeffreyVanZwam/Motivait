/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const brands = app.findCollectionByNameOrId('brands')
  const own = 'user = @request.auth.id'

  if (!collection(app, 'github_connections')) {
    app.save(new Collection({
      type: 'base',
      name: 'github_connections',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        { name: 'tokenEnc', type: 'text', max: 8000 },
        { name: 'login', type: 'text', max: 200 },
        { name: 'repos', type: 'json', maxSize: 200000 },
        { name: 'active', type: 'text', max: 200 },
        ...stamps(),
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_github_brand ON github_connections (brand)',
      ],
    }))
  }
}, (app) => {
  const existing = collection(app, 'github_connections')
  if (existing) app.delete(existing)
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
