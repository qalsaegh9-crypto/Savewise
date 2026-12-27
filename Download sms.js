/* SaveWise – Bank SMS reader add-on. Reads ?sms=... from the URL or pasted text,
   pre-fills the "Add transaction" form, and lets you review before saving. */
(function(){
const CAT_RULES=[
 ['Food',/lulu|carrefour|al ?jazira|megamart|mega mart|restaurant|cafe|caf[eé]|coffee|talabat|jahez|mcdonald|kfc|starbucks|costa|tim hortons|bakery|grocery|supermarket|hypermarket|food/i],
 ['Transport',/bapco|fuel|petrol|station|uber|careem|taxi|parking|car wash/i],
 ['Bills',/batelco|zain|stc|ewa|electricity|water|internet|telecom|mobile bill/i],
 ['Health',/pharmacy|hospital|clinic|medical|dental|gym|fitness/i],
 ['Entertainment',/cinema|vox|cineco|netflix|spotify|playstation|steam|shahid|osn/i],
 ['Education',/school|university|college|course|udemy|coursera|book/i],
 ['Housing',/rent|real estate|properties|furniture|ikea/i],
 ['Shopping',/amazon|noon|mall|h&m|zara|centrepoint|max |store|shop|apple\.com/i]];
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12};
const pad=n=>String(n).padStart(2,'0');
const todayISO=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
function parseSms(raw){
 const t=String(raw||'').replace(/\s+/g,' ').trim();if(!t)return null;
 // Amount: first BHD/BD amount that is not a balance
 const re=/(?:BHD|BD)\s*([\d,]+(?:\.\d{1,3})?)|([\d,]+(?:\.\d{1,3})?)\s*(?:BHD|BD)\b/gi;let m,amount=null;
 while((m=re.exec(t))){const before=t.slice(Math.max(0,m.index-28),m.index);if(/bal|balance|available|avl|limit/i.test(before))continue;const v=parseFloat((m[1]||m[2]).replace(/,/g,''));if(v>0){amount=v;break}}
 // Type
 const cr=t.search(/credited|received|deposit|salary|refund|reversal|incoming|transferred to your|has been added/i),db=t.search(/debited|purchase|spent|paid|payment|withdraw|\bpos\b|\batm\b|deducted|charged|transaction at|used at/i);
 const kind=cr>=0&&(db<0||cr<db)?'Income':'Expense';
 // Merchant / counterparty
 const mm=t.match(/(?:\bat\b|@|\bfrom\b|\bto\b|merchant:?)\s+([A-Za-z0-9&'.\-\/ ]{2,40}?)(?=\s+(?:on|for|with|using|via|card|ref|avl|available|bal|dated|at)\b|[,;]|\.\s|$)/i);
 let merchant=mm?mm[1].trim():'';if(/^(your|a\/c|ac|account|card)\b/i.test(merchant))merchant='';
 // Date: dd/mm/yyyy, dd-mm-yy, dd-MMM-yyyy, dd MMM yyyy
 let date=todayISO(),d;
 if((d=t.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/))){let y=+d[3];if(y<100)y+=2000;if(+d[2]>=1&&+d[2]<=12)date=`${y}-${pad(d[2])}-${pad(d[1])}`}
 else if((d=t.match(/\b(\d{1,2})[\s\-]([A-Za-z]{3})[a-z]*[\s\-,]*(\d{2,4})\b/))&&MON[d[2].toLowerCase()]){let y=+d[3];if(y<100)y+=2000;date=`${y}-${pad(MON[d[2].toLowerCase()])}-${pad(d[1])}`}
 if(date>todayISO())date=todayISO();
 // Category
 let category=kind==='Income'?(/salary|payroll/i.test(t)?'Salary':'Other income'):'Other';
 if(kind==='Expense'){const hay=merchant+' '+t;for(const [c,r] of CAT_RULES)if(r.test(hay)){category=c;break}}
 return{amount,kind,merchant,date,category};
}
window.SaveWiseParseSms=parseSms;
const $=s=>document.querySelector(s);
function fill(p){
 $('#fab').click(); // opens the Add transaction sheet (Expense by default)
 if(p.kind==='Income')$('#txKind button[data-kind="Income"]').click();
 const chip=[...document.querySelectorAll('#txCats .chip')].find(c=>c.textContent.trim().endsWith(p.category));if(chip)chip.click();
 if(p.amount)$('#txAmount').value=p.amount;$('#txDate').value=p.date;$('#txNote').value=(p.merchant||'Bank SMS').slice(0,120);
 $('#txErr').textContent=p.amount?'📩 Filled from your bank SMS — check the details, then tap Save.':'📩 Couldn’t find an amount in this SMS — please enter it.';
 $('#txErr').style.color=p.amount?'var(--green)':'var(--red)';
}
// "Paste bank SMS" panel inside the Add transaction sheet
function addPastePanel(){
 const form=$('#txForm');if(!form||$('#smsBox'))return;
 const wrap=document.createElement('div');wrap.style.marginTop='10px';
 wrap.innerHTML='<button type="button" class="btn soft sm" id="smsToggle">📩 Paste bank SMS</button><div id="smsBox" hidden style="margin-top:8px"><textarea id="smsText" rows="3" placeholder="Paste the full SMS from your bank" style="width:100%;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--text);font:inherit"></textarea><button type="button" class="btn primary sm" id="smsRead" style="margin-top:6px">Read SMS</button></div>';
 form.querySelector('.sheet-head').after(wrap);
 $('#smsToggle').onclick=async()=>{const box=$('#smsBox');box.hidden=!box.hidden;if(!box.hidden){try{const c=await navigator.clipboard.readText();if(c&&/BHD|BD/i.test(c))$('#smsText').value=c}catch(e){}$('#smsText').focus()}};
 $('#smsRead').onclick=()=>{const p=parseSms($('#smsText').value);if(!p)return;$('#smsBox').hidden=true;$('#txDlg').close();fill(p)};
}
// SMS passed in the link from the iPhone Shortcut: ...?sms=<text>
let pending=null;try{const q=new URLSearchParams(location.search);if(q.get('sms')){pending=q.get('sms');history.replaceState(null,'',location.pathname+location.hash)}}catch(e){}
const iv=setInterval(()=>{addPastePanel();const app=$('#appView');if(pending&&app&&!app.hidden&&$('#fab')){const p=parseSms(pending);pending=null;if(p)setTimeout(()=>fill(p),600)}if(!pending&&$('#smsBox'))clearInterval(iv)},400);
})();
