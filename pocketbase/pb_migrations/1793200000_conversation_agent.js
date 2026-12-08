/// <reference path="../pb_data/types.d.ts" />

migrate((app) => {
  const conversations = app.findCollectionByNameOrId('conversations')
  if (!conversations.fields.getByName('agent')) {
    conversations.fields.add(new TextField({ name: 'agent', max: 40 }))
    app.save(conversations)
  }
}, (app) => {
  const conversations = app.findCollectionByNameOrId('conversations')
  const field = conversations.fields.getByName('agent')
  if (field) {
    conversations.fields.removeById(field.id)
    app.save(conversations)
  }
})
