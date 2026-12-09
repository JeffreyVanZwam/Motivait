const greeting = /^(hallo|hello|hi|hoi|hey|dag|goedemorgen|goedemiddag|goedenavond)\b/i

export function conversationTitle(text: string, maxWords = 10) {
  const clean = text.replace(/[#>*_`]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const sentences = clean.split(/(?<=[.!?])\s+/).map(item => item.trim()).filter(Boolean)
  const picked = sentences.find(sentence => usefulSentence(sentence))
    || sentences.find(sentence => !greeting.test(sentence))
    || ''
  const words = picked.replace(/[.!?]+$/g, '').split(/\s+/).filter(Boolean).slice(0, maxWords)
  if (!words.length) return ''
  const title = words.join(' ')
  return title.charAt(0).toUpperCase() + title.slice(1)
}

function usefulSentence(sentence: string) {
  if (greeting.test(sentence)) return false
  if (/^(ik ben|i'm|i am)\b/i.test(sentence)) return false
  if (/\?\s*$/.test(sentence) && sentence.split(/\s+/).length <= 8) return false
  return true
}
