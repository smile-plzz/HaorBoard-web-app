const $ = selector => document.querySelector(selector);
const money = n => '৳' + Number(n).toLocaleString('en-BD');
const fmt = date => new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const escapeHTML = value => String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const showcaseMode=new URLSearchParams(location.search).get('showcase')==='nautilus';
if(showcaseMode){
  document.title='Nautilus concept preview — HaorBoard';
  $('.hero h1').innerHTML='A journey aboard<br><em>Nautilus.</em><br>A booking concept.';
  $('.hero p').textContent='See how one houseboat could present its trip, rooms, dates and offers in a clear booking experience.';
  $('.intro .section-kicker').textContent='OPERATOR CONCEPT PREVIEW';
  $('.demo-banner').innerHTML='<strong>Independent concept preview</strong><span>Nautilus has not approved this demo · illustrative dates, rooms and prices · no real bookings · <a href="/">View full marketplace</a></span>';
}
let catalog={boats:[]};
let current=null,chosenDate=null,chosenRoom=null,hold=null;
const modal=$('#modal'),modalBody=$('#modal-body');
const toast=message=>{const el=$('#toast');el.textContent=message;el.style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.style.display='none',4300)};
async function api(url,options={}) {
  const r=await fetch(url,{...options,headers:{'content-type':'application/json',...options.headers}});
  const data=await r.json();
  if (!r.ok) throw new Error(data.error||'Something went wrong');
  return data;
}
function open(html){modalBody.innerHTML=html;modal.showModal()}
function close(){modal.close();modalBody.innerHTML=''}
$('#close-modal').onclick=close;
modal.addEventListener('click',event=>{if(event.target===modal) close()});
function loading(button,promise){button.disabled=true;const label=button.textContent;button.textContent='Please wait…';return promise.finally(()=>{button.disabled=false;button.textContent=label})}
async function refresh(){
  catalog=await api('/api/catalog');
  const dates=[...new Set(catalog.boats.flatMap(b=>b.departures.map(d=>d.departure_date)))].sort();
  const select=$('#date-filter'),selected=select.value;
  select.innerHTML='<option value="">Any date</option>'+dates.map(d=>`<option value="${d}">${fmt(d)}</option>`).join('');
  select.value=dates.includes(selected)?selected:'';
  renderBoats();
}
function renderBoats(){
  const date=$('#date-filter').value,guests=Number($('#guests-filter').value);
  const items=catalog.boats.filter(b=>(!showcaseMode||b.showcase)&&b.departures.some(d=>(!date||d.departure_date===date)&&b.rooms.some(r=>r.capacity>=guests&&!d.unavailable.includes(r.id))));
  $('#result-count').textContent=`${items.length} boat${items.length===1?'':'s'} available`;
  $('#boats').innerHTML=items.length?items.map(b=>{
    const room=b.rooms.filter(r=>r.capacity>=guests).sort((a,c)=>a.capacity*a.price_per_person-c.capacity*c.price_per_person)[0];
    return `<article class="boat-card"><div class="card-art ${b.theme}"><span class="art-tag">${b.showcase?'SOURCED CONCEPT · UNVERIFIED':'SAMPLE HOUSEBOAT · SUNAMGANJ'}</span></div><div class="card-content">
      <span class="card-location">↗ ${escapeHTML(b.departure_point)}</span><h3>${escapeHTML(b.name)}</h3>
      <p>${escapeHTML(b.tagline)}</p><div class="card-line"></div><div class="card-meta"><div><small>Private rooms from</small><strong>${money(room.capacity*room.price_per_person)}</strong></div><button data-boat="${b.id}">Explore boat ↗</button></div></div></article>`;
  }).join(''):'<div class="empty">No rooms match those filters. Try another date or group size.</div>';
  document.querySelectorAll('[data-boat]').forEach(button=>button.onclick=()=>showBoat(Number(button.dataset.boat)));
}
$('#date-filter').onchange=renderBoats;$('#guests-filter').onchange=renderBoats;
function showBoat(id,dateId=null,roomId=null){
  current=catalog.boats.find(b=>b.id===id);
  chosenDate=current.departures.find(d=>d.id===dateId)||current.departures[0];
  chosenRoom=current.rooms.find(r=>r.id===roomId)||current.rooms.find(r=>chosenDate&&!chosenDate.unavailable.includes(r.id))||current.rooms[0];
  renderBoat();
}
function renderBoat(){
  if (!chosenDate) return open('<div class="modal-inner"><h2>No departures yet</h2><p>Check back later.</p></div>');
  const unavailable=chosenDate.unavailable.includes(chosenRoom.id);
  const listed=chosenRoom.capacity*chosenRoom.price_per_person;
  open(`<div class="modal-inner"><div class="section-kicker">${current.showcase?'INDEPENDENT CONCEPT PREVIEW':'THE BOAT'}</div><h2>${escapeHTML(current.name)}</h2><p class="muted">${escapeHTML(current.description)}<br>↗ ${escapeHTML(current.departure_point)} · ${escapeHTML(current.duration)}</p>
  ${current.showcase?`<p class="notice">Published trip details are a reference, not operator-confirmed inventory or an official Nautilus booking page. <a href="${escapeHTML(current.source_url)}" target="_blank" rel="noopener noreferrer">View the BD Cruise source ↗</a></p><div class="source-details"><b>Published trip outline</b><p>${escapeHTML(current.itinerary)}</p><b>Package example</b><p>${escapeHTML(current.inclusions)}</p><b>Not included</b><p>${escapeHTML(current.exclusions)}</p></div>`:''}
  <h3>Choose a departure</h3><div class="departure-list">${current.departures.map(d=>`<button class="date-pill ${d.id===chosenDate.id?'active':''}" data-date="${d.id}">${fmt(d.departure_date)}</button>`).join('')}</div>
  <h3>Choose a private room</h3><div class="room-list">${current.rooms.map(r=>`<button class="room-option ${r.id===chosenRoom.id?'active':''}" data-room="${r.id}" ${chosenDate.unavailable.includes(r.id)?'disabled':''}><span><b>${escapeHTML(r.name)}</b><small>Up to ${r.capacity} guest${r.capacity===1?'':'s'} · ${escapeHTML(r.features.join(' · '))}${chosenDate.unavailable.includes(r.id)?' · Unavailable':''}</small></span><strong>${money(r.capacity*r.price_per_person)}</strong></button>`).join('')}</div>
  <div class="booking-summary"><div>${escapeHTML(chosenRoom.name)} · up to ${chosenRoom.capacity} guests</div><strong>${money(listed)} total</strong><div>At ${money(chosenRoom.price_per_person)} × ${chosenRoom.capacity} places · private room · package included</div></div>
  <p class="notice">Preview only: no money is collected. ${current.showcase?'These dates, cabin entries and the ৳15,000 per-person rate are illustrative, not Nautilus-approved availability or a current quote.':'These boats and dates are fictional.'} A pending offer does not reserve the room.</p>
  <div class="actions"><button class="button dark" id="book-now" ${unavailable?'disabled':''}>Book at listed price ↗</button><button class="button ghost" id="make-offer" ${unavailable?'disabled':''}>Make an offer</button></div></div>`);
  modalBody.querySelectorAll('[data-date]').forEach(btn=>btn.onclick=()=>{chosenDate=current.departures.find(d=>d.id===Number(btn.dataset.date));if(chosenDate.unavailable.includes(chosenRoom.id))chosenRoom=current.rooms.find(r=>!chosenDate.unavailable.includes(r.id))||current.rooms[0];renderBoat()});
  modalBody.querySelectorAll('[data-room]').forEach(btn=>btn.onclick=()=>{chosenRoom=current.rooms.find(r=>r.id===Number(btn.dataset.room));renderBoat()});
  $('#book-now').onclick=()=>startHold();
  $('#make-offer').onclick=offerForm;
}
async function startHold(offerId=null,guestCount=null){
  try{
    hold=await api('/api/holds',{method:'POST',body:JSON.stringify({departure_id:chosenDate.id,room_id:chosenRoom.id,guest_count:guestCount||chosenRoom.capacity,offer_id:offerId})});
    checkout();
    await refresh();
  }catch(e){toast(e.message);await refresh()}
}
function checkout(){
  open(`<div class="modal-inner"><div class="section-kicker">SIMULATED CHECKOUT</div><h2>Almost on your way.</h2><p class="muted">Your room is held until ${new Date(hold.expires_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}. Payment is simulated in this prototype.</p>
  <div class="booking-summary">${escapeHTML(hold.boat)} · ${escapeHTML(hold.room)}<br>${fmt(hold.date)} · ${hold.guest_count} guest${hold.guest_count===1?'':'s'}<br><strong>${money(hold.amount)} total</strong><br><small>Illustrative platform fee: ${money(hold.fee)} included in total.</small></div>
  <form class="form" id="checkout-form"><label>Your name<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label><label>Phone number<input name="phone" type="tel" required placeholder="01XXXXXXXXX" autocomplete="tel"></label><p class="notice">Demo checkout. Clicking confirm creates a sample booking without charging you.</p><button class="button dark" type="submit">Confirm sample booking ↗</button></form></div>`);
  $('#checkout-form').onsubmit=async e=>{
    e.preventDefault();
    const form=e.currentTarget;
    try{
      const result=await loading(form.querySelector('button'),api('/api/checkout',{method:'POST',body:JSON.stringify({hold_id:hold.id,guest_name:form.elements.namedItem('name').value,guest_phone:form.elements.namedItem('phone').value})}));
      const id=result.booking_id;await refresh();confirmation(id);
    }catch(err){toast(err.message);if(err.message.includes('expired')){close();await refresh()}}
  };
}
async function confirmation(id){
  const b=await api('/api/bookings/'+encodeURIComponent(id));
  open(`<div class="modal-inner"><div class="section-kicker">SAMPLE RESERVATION</div><h2>Your trip is on the horizon.</h2><p class="muted">This is a simulated confirmation; it cannot be used to board a boat.</p>
  <div class="booking-summary"><b>Booking ID: ${escapeHTML(b.id)}</b><br>${escapeHTML(b.boat_name)} · ${escapeHTML(b.room_name)}<br>${fmt(b.departure_date)} – ${fmt(b.return_date)}<br>${b.guest_count} guests · ${money(b.amount)}<br>Boarding: ${escapeHTML(b.departure_point)}</div>
  <p class="notice">${escapeHTML(b.terms_snapshot)}</p><button class="button dark" id="done">Back to boats ↗</button></div>`);
  $('#done').onclick=close;
}
function offerForm(){
  open(`<div class="modal-inner"><div class="section-kicker">MAKE IT YOURS</div><h2>Propose a price.</h2><p class="muted">${escapeHTML(current.name)} · ${escapeHTML(chosenRoom.name)} · ${fmt(chosenDate.departure_date)}. Listed total: ${money(chosenRoom.capacity*chosenRoom.price_per_person)}.</p>
  <form class="form" id="offer-form"><label>Number of guests<input name="guests" type="number" min="1" max="${chosenRoom.capacity}" value="${Math.min(Number($('#guests-filter').value),chosenRoom.capacity)}" required></label>
  <label>Your total offer (BDT)<input name="amount" type="number" min="1000" step="1" required placeholder="e.g. 65000"></label>
  <label>Your name<input name="name" required minlength="2" maxlength="100"></label><label>Phone number<input name="phone" type="tel" required placeholder="01XXXXXXXXX"></label>
  <p class="notice">Offers last 48 hours. The room remains available to other guests until an accepted offer is paid.</p><button class="button dark" type="submit">Send offer ↗</button></form></div>`);
  $('#offer-form').onsubmit=async e=>{
    e.preventDefault();const form=e.currentTarget;
    try{
      const result=await loading(form.querySelector('button'),api('/api/offers',{method:'POST',body:JSON.stringify({
        departure_id:chosenDate.id,room_id:chosenRoom.id,guest_count:Number(form.guests.value),
        amount:Number(form.elements.namedItem('amount').value),guest_name:form.elements.namedItem('name').value,guest_phone:form.elements.namedItem('phone').value
      })}));
      offerStatus(result.id,form.elements.namedItem('phone').value);
    }catch(err){toast(err.message)}
  };
}
async function offerStatus(id,phone=''){
  try{
    const o=await api('/api/offers/'+encodeURIComponent(id));
    open(`<div class="modal-inner"><div class="section-kicker">YOUR OFFER</div><h2>${o.status==='accepted'?'Your offer was accepted.':'Offer '+escapeHTML(o.status)+'.'}</h2>
    <div class="booking-summary"><b>${escapeHTML(o.id)}</b><br>Your offer: ${money(o.proposed_amount)}<br>${o.final_amount?'Current agreed price: '+money(o.final_amount)+'<br>':''}Status: ${escapeHTML(o.status)}<br>Expires: ${new Date(o.expires_at).toLocaleString('en-GB')}</div>
    <p class="muted">Save this offer ID to check its status later. The room is only reserved when checkout starts.</p>
    <div class="actions">${o.status==='accepted'?'<button class="button dark" id="offer-pay">Proceed to demo checkout ↗</button>':''}
    ${o.status==='countered'?'<button class="button dark" id="accept-counter">Accept counteroffer</button>':''}
    <button class="button ghost" id="offer-refresh">Refresh status</button></div></div>`);
    $('#offer-refresh').onclick=()=>offerStatus(id,phone);
    if(o.status==='accepted') $('#offer-pay').onclick=()=>{current=catalog.boats.find(b=>b.rooms.some(r=>r.id===o.room_id));chosenDate=current.departures.find(d=>d.id===o.departure_id);chosenRoom=current.rooms.find(r=>r.id===o.room_id);startHold(id,o.guest_count)};
    if(o.status==='countered') $('#accept-counter').onclick=async()=>{
      const number=phone||prompt('Enter the phone number used for this offer');
      if(!number)return;
      try{await api('/api/offers/'+encodeURIComponent(id)+'/accept',{method:'POST',body:JSON.stringify({phone:number})});offerStatus(id,number)}
      catch(err){toast(err.message)}
    };
  }catch(err){toast(err.message)}
}
$('#owner-link').onclick=owner;
async function owner(){
  const session=await api('/api/session');
  if(!session.admin){
    open(`<div class="modal-inner"><div class="section-kicker">OWNER ACCESS</div><h2>Welcome aboard.</h2><p class="muted">Prototype owner dashboard for inventory and offers.</p><form class="form" id="login-form"><label>Owner password<input name="password" type="password" required></label><button class="button dark">Open dashboard ↗</button></form></div>`);
    $('#login-form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget;try{await loading(form.querySelector('button'),api('/api/login',{method:'POST',body:JSON.stringify({password:form.password.value})}));owner()}catch(err){toast(err.message)}};return;
  }
  const overview=await api('/api/owner/overview');
  open(`<div class="modal-inner"><div class="section-kicker">OWNER DASHBOARD · DEMO</div><h2>Trips & offers.</h2><p class="muted">Room blocks cover bookings made outside HaorBoard. Demo owner access is shared across sample boats.</p>
  <form class="form" id="departure-form"><h3>Add a departure</h3><label>Boat<select name="boat">${catalog.boats.map(b=>`<option value="${b.id}">${escapeHTML(b.name)}</option>`).join('')}</select></label><label>Departure date<input name="date" type="date" required></label><button class="button dark">Add departure</button></form>
  <form class="form" id="block-form"><h3>Block a room sold elsewhere</h3><label>Boat<select name="boat">${catalog.boats.map(b=>`<option value="${b.id}">${escapeHTML(b.name)}</option>`).join('')}</select></label><label>Departure<select name="departure"></select></label><label>Room<select name="room"></select></label><button class="button ghost">Block room</button></form>
  <h3>Offers</h3><div class="owner-grid">${overview.offers.length?overview.offers.map(o=>`<div class="owner-item"><b>${escapeHTML(o.boat_name)} · ${escapeHTML(o.room_name)}</b> · ${fmt(o.departure_date)}<br>${escapeHTML(o.guest_name)} · ${escapeHTML(o.guest_phone)} · ${o.guest_count} guests<br>Offered ${money(o.proposed_amount)} · <b>${escapeHTML(o.status)}</b> ${o.final_amount?'· '+money(o.final_amount):''}<br><small>${escapeHTML(o.id)}</small>${['pending','countered'].includes(o.status)?`<div><button data-offer-action="accept" data-id="${o.id}">Accept</button><button data-offer-action="counter" data-id="${o.id}">Counter</button><button data-offer-action="decline" data-id="${o.id}">Decline</button></div>`:''}</div>`).join(''):'<div class="empty">No offers yet.</div>'}</div>
  <h3>Bookings & external blocks</h3><div class="owner-grid">${overview.bookings.length?overview.bookings.map(b=>`<div class="owner-item"><b>${escapeHTML(b.boat_name)} · ${escapeHTML(b.room_name)}</b> · ${fmt(b.departure_date)}<br>${escapeHTML(b.guest_name)} · ${escapeHTML(b.guest_phone)}<br>${money(b.amount)} · ${escapeHTML(b.id)}</div>`).join(''):'<div class="empty">No bookings yet.</div>'}</div>
  <div class="actions" style="margin-top:26px"><button class="button ghost" id="owner-refresh">Refresh</button><button class="button ghost" id="owner-logout">Sign out</button></div></div>`);
  const depForm=$('#departure-form'),blockForm=$('#block-form');
  function fill(){
    const boat=catalog.boats.find(b=>b.id===Number(blockForm.elements.namedItem('boat').value));
    blockForm.elements.namedItem('departure').innerHTML=boat.departures.map(d=>`<option value="${d.id}">${fmt(d.departure_date)}</option>`).join('');
    blockForm.elements.namedItem('room').innerHTML=boat.rooms.map(r=>`<option value="${r.id}">${escapeHTML(r.name)}</option>`).join('');
  }
  blockForm.elements.namedItem('boat').onchange=fill;fill();
  depForm.onsubmit=async e=>{e.preventDefault();try{await api('/api/owner/departures',{method:'POST',body:JSON.stringify({boat_id:Number(depForm.elements.namedItem('boat').value),departure_date:depForm.elements.namedItem('date').value})});await refresh();owner()}catch(err){toast(err.message)}};
  blockForm.onsubmit=async e=>{e.preventDefault();try{await api('/api/owner/rooms/block',{method:'POST',body:JSON.stringify({departure_id:Number(blockForm.elements.namedItem('departure').value),room_id:Number(blockForm.elements.namedItem('room').value)})});await refresh();owner()}catch(err){toast(err.message)}};
  modalBody.querySelectorAll('[data-offer-action]').forEach(btn=>btn.onclick=async()=>{
    let amount;
    if(btn.dataset.offerAction==='counter'){amount=Number(prompt('Counteroffer total price (BDT)'));if(!Number.isSafeInteger(amount)||amount<1000)return}
    try{await api('/api/owner/offers/'+btn.dataset.id,{method:'POST',body:JSON.stringify({action:btn.dataset.offerAction,amount})});owner()}catch(err){toast(err.message)}
  });
  $('#owner-refresh').onclick=owner;
  $('#owner-logout').onclick=async()=>{await api('/api/logout',{method:'POST'});close()};
}
refresh().catch(err=>toast(err.message));
if(location.pathname==='/owner')owner();
