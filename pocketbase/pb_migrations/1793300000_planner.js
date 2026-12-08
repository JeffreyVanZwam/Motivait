/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const own = 'user = @request.auth.id'

  if (!collection(app, 'planner_settings')) {
    app.save(new Collection({
      type: 'base',
      name: 'planner_settings',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        { name: 'hours', type: 'json', maxSize: 20000 },
        { name: 'plannedFor', type: 'text', max: 10 },
        { name: 'googleRefreshEnc', type: 'text', max: 4000 },
        { name: 'googleEmail', type: 'text', max: 320 },
        { name: 'googleCalendarId', type: 'text', max: 400 },
        ...stamps(),
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_planner_settings_user ON planner_settings (user)',
      ],
    }))
  }

  if (!collection(app, 'planner_blocks')) {
    app.save(new Collection({
      type: 'base',
      name: 'planner_blocks',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        { name: 'title', type: 'text', required: true, max: 120 },
        { name: 'note', type: 'text', max: 500 },
        { name: 'startsAt', type: 'date', required: true },
        { name: 'endsAt', type: 'date', required: true },
        { name: 'source', type: 'text', required: true, max: 20 },
        ...stamps(),
      ],
      indexes: [
        'CREATE INDEX idx_planner_blocks_user_start ON planner_blocks (user, startsAt)',
      ],
    }))
  }
}, (app) => {
  for (const name of ['planner_blocks', 'planner_settings']) {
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
