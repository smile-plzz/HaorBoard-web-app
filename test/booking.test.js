import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir=mkdtempSync(path.join(os.tmpdir(),'haorboard-test-'));
const port=32000+Math.floor(Math.random()*10000);
const base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['server.js'],{cwd:path.resolve(''),env:{...process.env,DATA_DIR:dir,PORT:String(port),ADMIN_PASSWORD:'test-secret',SESSION_SECRET:'test-signature-secret'},stdio:'ignore'});
async function call(route,body,cookie=''){
  const response=await fetch(base+route,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie},body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')};
}
async function ready(){
  for(let i=0;i<60;i++){try{const r=await call('/api/health');if(r.status===200)return}catch{} await new Promise(resolve=>setTimeout(resolve,50))}
  throw Error('Server did not start');
}
test('room holds prevent duplicate bookings; offers do not hold inventory',async()=>{
  try {
    await ready();
    const {data}=await call('/api/catalog');
    const nautilus=data.boats.find(b=>b.showcase===1);
    assert.ok(nautilus);
    assert.equal(nautilus.source_url,'https://www.bdcruise.com/nautilus/');
    assert.equal(nautilus.rooms.find(r=>r.name==='Cabin A example').capacity,6);
    assert.equal(nautilus.rooms.find(r=>r.name==='Penthouse example').price_per_person,15000);
    const boat=data.boats[0],departure=boat.departures[0],room=boat.rooms[1];
    const key={departure_id:departure.id,room_id:room.id,guest_count:2};
    const offer=await call('/api/offers',{...key,amount:16000,guest_name:'Test Guest',guest_phone:'01700000000'});
    assert.equal(offer.status,201);
    const hold=await call('/api/holds',key);
    assert.equal(hold.status,201);
    assert.equal(hold.data.amount,room.price_per_person*room.capacity);
    assert.equal((await call('/api/holds',key)).status,409);
    const booking=await call('/api/checkout',{hold_id:hold.data.id,guest_name:'Test Guest',guest_phone:'01700000000'});
    assert.equal(booking.status,201);
    assert.equal((await call('/api/holds',key)).status,409);
    const confirmation=await call('/api/bookings/'+booking.data.booking_id);
    assert.equal(confirmation.data.room_name,room.name);
    assert.equal(confirmation.data.guest_phone,undefined);
    const login=await call('/api/login',{password:'test-secret'});
    assert.equal(login.status,200);
    const owner=await call('/api/owner/overview',undefined,login.cookie.split(';')[0]);
    assert.equal(owner.data.bookings.length,1);
    assert.equal((await call('/api/owner/rooms/block',key,login.cookie.split(';')[0])).status,409);
    const another=boat.rooms[2];
    const offer2=await call('/api/offers',{departure_id:departure.id,room_id:another.id,guest_count:3,amount:25000,guest_name:'Offer Guest',guest_phone:'01800000000'});
    assert.equal(offer2.status,201);
    const accepted=await call('/api/owner/offers/'+offer2.data.id,{action:'accept'},login.cookie.split(';')[0]);
    assert.equal(accepted.status,200);
    const discounted=await call('/api/holds',{departure_id:departure.id,room_id:another.id,guest_count:3,offer_id:offer2.data.id});
    assert.equal(discounted.status,201);
    assert.equal(discounted.data.amount,25000);
    const lastRoom=boat.rooms[3];
    const parallel=await Promise.all([
      call('/api/holds',{departure_id:departure.id,room_id:lastRoom.id,guest_count:8}),
      call('/api/holds',{departure_id:departure.id,room_id:lastRoom.id,guest_count:8})
    ]);
    assert.deepEqual(parallel.map(x=>x.status).sort(),[201,409]);
  } finally {
    child.kill();
    rmSync(dir,{recursive:true,force:true});
  }
});
