/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  for (const collection of app.findAllCollections()) {
    if (collection.name.startsWith('_')) continue
    if (collection.name === 'users' || collection.type === 'auth') {
      collection.updateRule = [
        'id = @request.auth.id',
        '@request.body.role:isset = false',
        '@request.body.email:isset = false',
        '@request.body.verified:isset = false',
        '@request.body.emailVisibility:isset = false',
        '@request.body.tokenKey:isset = false',
        '@request.body.id:isset = false',
      ].join(' && ')
      app.save(collection)
      continue
    }
    if (!collection.updateRule) continue
    const locks = []
    for (const name of ['user', 'brand', 'conversation', 'post', 'campaign', 'series', 'account', 'folder', 'agent', 'skill']) {
      if (collection.fields.getByName(name)) locks.push(`@request.body.${name}:isset = false`)
    }
    const missing = locks.filter(lock => !collection.updateRule.includes(lock))
    if (!missing.length) continue
    collection.updateRule = `(${collection.updateRule}) && ${missing.join(' && ')}`
    app.save(collection)
  }
}, (app) => {
  const users = app.findCollectionByNameOrId('users')
  users.updateRule = 'id = @request.auth.id'
  app.save(users)
  for (const collection of app.findAllCollections()) {
    if (!collection.updateRule || collection.name === 'users') continue
    const cleaned = collection.updateRule
      .replace(/\s*&&\s*@request\.body\.[a-zA-Z]+:isset = false/g, '')
      .replace(/^\((.*)\)$/, '$1')
    if (cleaned !== collection.updateRule) {
      collection.updateRule = cleaned
      app.save(collection)
    }
  }
})
