
export async function ocrExtract(fileOrUrl){
  const { Tesseract } = await import('tesseract.js')
  const res = await Tesseract.recognize(fileOrUrl, 'ara+eng')
  const lines = (res?.data?.lines || []).map(l => (l.text||'').trim()).filter(Boolean)
  return lines
}
export function cleanLine(s){
  if(!s) return ''
  s = s.replace(/[\u200E\u200F\u202A-\u202E]/g,'')
  s = s.replace(/[|،:؛••·]/g,' ').replace(/\s+/g,' ').trim()
  s = s.replace(/[©#@*+=~^`"“”'’\[\]\(\)\u2500-\u257F<>]/g,' ')
  s = s.replace(/[^\u0600-\u06FF0-9A-Za-z\-\|\s]/g,' ').replace(/\s+/g,' ').trim()
  return s
}
export function parseNameCode(line){
  const t = cleanLine(line)
  if(!t) return { name:'', code:'' }
  let m = t.match(/^(.+?)\s*[|]\s*([A-Za-z0-9\-]+)$/)
  if(m) return { name: m[1].trim(), code: m[2].trim() }
  m = t.match(/^(.+?)\s+([A-Za-z]{0,4}-?\d{1,4})$/i)
  if(m) return { name: m[1].trim(), code: m[2].trim() }
  m = t.match(/^([A-Za-z]{0,4}-?\d{1,4})\s+(.+)$/i)
  if(m) return { name: m[2].trim(), code: m[1].trim() }
  const parts = t.split(' ')
  const last = parts[parts.length-1]
  if(/^[A-Za-z0-9\-]{1,6}$/.test(last) && parts.length>1){
    return { name: parts.slice(0,-1).join(' ').trim(), code: last.trim() }
  }
  return { name: t.trim(), code: '' }
}
