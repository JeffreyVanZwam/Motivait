/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const users = app.findCollectionByNameOrId('users')
  const brands = app.findCollectionByNameOrId('brands')
  const files = app.findCollectionByNameOrId('library_files')
  const conversations = app.findCollectionByNameOrId('conversations')
  const messages = app.findCollectionByNameOrId('messages')
  const own = 'user = @request.auth.id'

  if (!brands.fields.getByName('brainPending')) {
    brands.fields.add(new JSONField({ name: 'brainPending', maxSize: 100000 }))
    app.save(brands)
  }

  let messagesChanged = false
  if (!messages.fields.getByName('agent')) {
    messages.fields.add(new TextField({ name: 'agent', max: 40 }))
    messagesChanged = true
  }
  if (!messages.fields.getByName('speaker')) {
    messages.fields.add(new TextField({ name: 'speaker', max: 200 }))
    messagesChanged = true
  }
  if (messagesChanged) app.save(messages)

  if (!collection(app, 'agents')) app.save(new Collection({
    type: 'base',
    name: 'agents',
    listRule: own,
    viewRule: own,
    createRule: own,
    updateRule: own,
    deleteRule: own,
    fields: [
      relation('user', users.id, true, true),
      relation('brand', brands.id, true, true),
      { name: 'slug', type: 'text', required: true, max: 80 },
      { name: 'name', type: 'text', required: true, max: 120 },
      { name: 'role', type: 'text', max: 300 },
      { name: 'systemPrompt', type: 'text', max: 20000 },
      relation('avatar', files.id, false, false),
      { name: 'color', type: 'text', max: 20 },
      { name: 'kind', type: 'text', required: true, max: 40 },
      { name: 'module', type: 'text', max: 40 },
      { name: 'enabled', type: 'bool' },
      ...stamps(),
    ],
    indexes: [
      'CREATE UNIQUE INDEX idx_agents_brand_slug ON agents (brand, slug)',
    ],
  }))

  const agentId = app.findCollectionByNameOrId('agents').id

  if (!collection(app, 'skills')) {
    app.save(new Collection({
      type: 'base',
      name: 'skills',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        { name: 'slug', type: 'text', required: true, max: 80 },
        { name: 'name', type: 'text', required: true, max: 160 },
        { name: 'description', type: 'text', max: 2000 },
        { name: 'instructions', type: 'text', max: 200000 },
        { name: 'toolIds', type: 'json', maxSize: 20000 },
        { name: 'source', type: 'text', required: true, max: 40 },
        { name: 'origin', type: 'text', max: 300 },
        ...stamps(),
      ],
      indexes: [
        'CREATE INDEX idx_skills_brand ON skills (brand, slug)',
      ],
    }))
  }

  const skills = app.findCollectionByNameOrId('skills')

  if (!collection(app, 'agent_skills')) {
    app.save(new Collection({
      type: 'base',
      name: 'agent_skills',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        relation('agent', agentId, true, true),
        { name: 'skillSlug', type: 'text', max: 80 },
        relation('skill', skills.id, false, true),
        ...stamps(),
      ],
      indexes: [
        'CREATE INDEX idx_agent_skills_agent ON agent_skills (agent)',
      ],
    }))
  }

  if (!collection(app, 'mautic_connections')) {
    app.save(new Collection({
      type: 'base',
      name: 'mautic_connections',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        { name: 'baseUrl', type: 'text', required: true, max: 500 },
        { name: 'authMode', type: 'text', required: true, max: 20 },
        { name: 'username', type: 'text', max: 200 },
        { name: 'passwordEnc', type: 'text', max: 8000 },
        { name: 'clientId', type: 'text', max: 300 },
        { name: 'clientSecretEnc', type: 'text', max: 8000 },
        { name: 'refreshEnc', type: 'text', max: 8000 },
        { name: 'accessEnc', type: 'text', max: 8000 },
        { name: 'expiresAt', type: 'date' },
        ...stamps(),
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_mautic_brand ON mautic_connections (brand)',
      ],
    }))
  }

  if (!collection(app, 'mautic_flows')) {
    app.save(new Collection({
      type: 'base',
      name: 'mautic_flows',
      listRule: own,
      viewRule: own,
      createRule: own,
      updateRule: own,
      deleteRule: own,
      fields: [
        relation('user', users.id, true, true),
        relation('brand', brands.id, true, true),
        relation('conversation', conversations.id, false, false),
        { name: 'name', type: 'text', required: true, max: 200 },
        { name: 'status', type: 'text', required: true, max: 40 },
        { name: 'spec', type: 'json', maxSize: 500000 },
        { name: 'remote', type: 'json', maxSize: 100000 },
        ...stamps(),
      ],
    }))
  }
}, (app) => {
  const messages = app.findCollectionByNameOrId('messages')
  for (const name of ['agent', 'speaker']) {
    const field = messages.fields.getByName(name)
    if (field) messages.fields.removeById(field.id)
  }
  app.save(messages)
  const brands = app.findCollectionByNameOrId('brands')
  const pending = brands.fields.getByName('brainPending')
  if (pending) {
    brands.fields.removeById(pending.id)
    app.save(brands)
  }
  for (const name of ['mautic_flows', 'mautic_connections', 'agent_skills', 'skills', 'agents']) {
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
