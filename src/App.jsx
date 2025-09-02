
import React, { useEffect, useRef, useState } from 'react'
import { ocrExtract, parseNameCode } from './ocr.js'

function preprocessImage(file){
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      const maxW = 2000
      let w = img.width, h = img.height
      if(w > maxW){ h = Math.round(h * (maxW / w)); w = maxW }
      canvas.width = w; canvas.height = h
      ctx.drawImage(img, 0, 0, w, h)
      const imageData = ctx.getImageData(0,0,w,h)
      const data = imageData.data
      const contrast = 1.4
      const brightness = 12
      for(let i=0;i<data.length;i+=4){
        const gray = 0.299*data[i] + 0.587*data[i+1] + 0.114*data[i+2]
        let v = (gray - 128) * contrast + 128 + brightness
        v = Math.max(0, Math.min(255, v))
        data[i] = data[i+1] = data[i+2] = v
      }
      ctx.putImageData(imageData,0,0)
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(url)
        resolve(blob)
      }, 'image/png', 0.95)
    }
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e) }
    img.src = url
  })
}

export default function App(){
  const [recipient, setRecipient] = useState('')
  const [deputy, setDeputy] = useState('')
  const [recipientErr, setRecipientErr] = useState(false)
  const [deputyErr, setDeputyErr] = useState(false)
  const [notes, setNotes] = useState('تحديث')
  const [imageUrl, setImageUrl] = useState(null)
  const [people, setPeople] = useState([])
  const [finalText, setFinalText] = useState('')
  const [busy, setBusy] = useState(false)
  const dropRef = useRef(null)

  useEffect(()=>{
    const theme = localStorage.getItem('theme') || 'light'
    document.documentElement.classList.toggle('dark', theme==='dark')
  },[])

  function toggleTheme(){ const isDark = document.documentElement.classList.toggle('dark'); localStorage.setItem('theme', isDark ? 'dark' : 'light') }

  function onFile(e){ const f = e.target.files?.[0]; if(f){ const url = URL.createObjectURL(f); setImageUrl(url); processAndOCR(f) } }

  useEffect(()=>{
    function onPaste(e){
      const items = e.clipboardData?.items || []
      for(const it of items){
        if(it.type?.startsWith('image/')){
          const f = it.getAsFile()
          const url = URL.createObjectURL(f)
          setImageUrl(url)
          processAndOCR(f)
          e.preventDefault()
          break
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return ()=> window.removeEventListener('paste', onPaste)
  },[])

  useEffect(()=>{
    const el = dropRef.current; if(!el) return
    const prevent=e=>{ e.preventDefault(); e.stopPropagation() }
    const drop=e=>{ prevent(e); const f = e.dataTransfer?.files?.[0]; if(f){ const url=URL.createObjectURL(f); setImageUrl(url); processAndOCR(f) } }
    el.addEventListener('dragover', prevent); el.addEventListener('dragenter', prevent); el.addEventListener('drop', drop)
    return ()=>{ el.removeEventListener('dragover', prevent); el.removeEventListener('dragenter', prevent); el.removeEventListener('drop', drop) }
  },[])

  async function processAndOCR(file){
    setBusy(true)
    try{
      const pre = await preprocessImage(file)
      const lines = await ocrExtract(pre)
      const arr = []
      for(const ln of lines){
        if(!/[\u0600-\u06FF]/.test(ln)) continue
        const { name, code } = parseNameCode(ln)
        if(!name) continue
        const lower = ln.toLowerCase()
        let status = 'field'
        if(lower.includes('مشغول')) status = 'busy'
        else if(lower.includes('خارج')) status = 'oos'
        arr.push({ name: name.trim(), code: code.trim(), status })
      }
      const seen = new Set(); const unique = []
      for(const p of arr){ const key = (p.name+'|'+p.code).trim(); if(!seen.has(key)){ seen.add(key); unique.push(p) } }
      setPeople(unique)
    }catch(err){
      console.error(err)
      alert('تعذر استخراج النص من الصورة — حاول بصورة أنقى أو اضبط يدوياً')
    }finally{ setBusy(false) }
  }

  function generate(){
    const rEmpty = !recipient.trim(); const dEmpty = !deputy.trim(); setRecipientErr(rEmpty); setDeputyErr(dEmpty); if(rEmpty||dEmpty) return
    const recName = (recipient||'').split('|')[0].trim()
    const filtered = people.filter(p => p.name.trim() !== recName && p.name.trim() !== '')
    const inField = filtered.filter(p => p.status !== 'oos')
    const oos = filtered.filter(p => p.status === 'oos')
    const totalField = inField.length + 1
    const fieldLines = inField.map(p => `${p.name}${p.code? ' | ' + p.code : ''}${p.status==='busy' ? ' (مشغول)' : ''}`).join('\\n')
    const oosLines = oos.map(p => `${p.name}${p.code? ' | ' + p.code : ''}`).join('\\n')
    const text = `📌 استلام العمليات 📌

المستلم : ${recipient}

النائب : ${deputy}

عدد و اسماء الوحدات الاسعافيه في الميدان :{${totalField}}
${fieldLines ? fieldLines + '\\n' : ''}
خارج الخدمة : (${oos.length})
${oosLines ? oosLines + '\\n' : ''}

🎙️ تم استلام العمليات و جاهزون للتعامل مع البلاغات
الملاحظات : ${notes}`
    setFinalText(text)
  }

  async function copyText(){ if(!finalText) return; try{ await navigator.clipboard.writeText(finalText); alert('تم النسخ ✅') }catch(e){ alert('انسخ يدوياً') } }

  return (
    <div className="container">
      <div className="header">
        <img src="/logo-left.png" className="left" alt="logo left" />
        <div className="title">تحديث مركز العمليات للصحة</div>
        <img src="/logo-right.png" className="right" alt="logo right" />
      </div>

      <div className="toolbar">
        <button className="btn purple" onClick={toggleTheme}>وضع داكن/فاتح</button>
      </div>

      <div className="card">
        <div className="grid2">
          <div>
            <label className="label">المستلم</label>
            <input className="input" placeholder="الاسم + كود" value={recipient} onChange={e=>setRecipient(e.target.value)} />
            {recipientErr && <div className="hint">يجب عليك كتابة الاسم مع كود</div>}
          </div>
          <div>
            <label className="label">النائب</label>
            <input className="input" placeholder="الاسم + كود" value={deputy} onChange={e=>setDeputy(e.target.value)} />
            {deputyErr && <div className="hint">يجب عليك كتابة الاسم مع كود</div>}
          </div>
        </div>

        <div className="grid2" style={{marginTop:12}}>
          <div>
            <label className="label">📷 ارفع صورة (أو الصق بـ Ctrl+V)</label>
            <input className="input" type="file" accept="image/*" onChange={onFile} />
            <div className="small">يفضل صور واضحة - سيُجرى تحسين تلقائي للصورة قبل OCR</div>
          </div>
          <div>
            <label className="label">أو اسحب وأفلِت هنا</label>
            <div ref={dropRef} className="drop">اسحب الصورة وأفلِتها هنا</div>
          </div>
        </div>

        {imageUrl && <img src={imageUrl} alt="preview" className="preview" />}

        {people.length>0 && (
            <div style={{marginTop:12}}>
              <div className="label">القائمة المستخرجة (اضبط الحالات إن احتجت):</div>
              <div className="list">
                {people.map((p,idx)=>(
                  <div className="item" key={idx}>
                    <input className="input" value={p.name} onChange={e=>{ const cp=[...people]; cp[idx].name=e.target.value; setPeople(cp) }} />
                    <input className="input" value={p.code} onChange={e=>{ const cp=[...people]; cp[idx].code=e.target.value; setPeople(cp) }} />
                    <select className="select" value={p.status} onChange={e=>{ const cp=[...people]; cp[idx].status=e.target.value; setPeople(cp) }}>
                      <option value="field">في الميدان</option>
                      <option value="busy">مشغول (في الميدان)</option>
                      <option value="oos">خارج الخدمة</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
        )}

        <div style={{marginTop:12, display:'flex', gap:10}}>
          <button className="btn purple" onClick={processAndOCR}>{busy? 'جاري التحليل…' : 'استخراج من الصورة (OCR)'}</button>
          <button className="btn purple" onClick={generate}>{busy? 'جاري التحليل…' : 'توليد النص النهائي'}</button>
          <button className="btn" onClick={copyText} disabled={!finalText}>نسخ النتيجة</button>
        </div>
      </div>

      <div className="card">
        <label className="label">النتيجة النهائية</label>
        <div className="finalBox">{finalText || 'النتيجة النهائية ستظهر هنا بالنموذج المطلوب…'}</div>
        <div className="footerNote">المستلم يُحتسب ضمن العدد ولا يُعرض ضمن قائمة الميدان.</div>
      </div>
    </div>
  )
}
