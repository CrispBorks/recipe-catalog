import { BASE, launch, ok } from './_harness.mjs';
const b=await launch();
const page=await b.newPage({viewport:{width:390,height:1000}});
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const KEY='letmein';
let store=[{id:'test-soup',title:'Test Soup',tags:['dinner'],time:20,servings:4,
            ingredients:[{qty:2,unit:'cups',name:'stock'}],steps:['Simmer.'],notes:['Good with bread.']},
           {id:'other',title:'Other Thing',time:5,steps:['Wait.']}];
let posts=0;

// Edits are writes, so they need the same session as add and delete.
let signedIn=false;
await page.route('**/api/session', r=>{
  const body=JSON.parse(r.request().postData()||'{}');
  if(body.key!==KEY) return r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Wrong key.'})});
  signedIn=true;
  return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true})});
});
await page.route('**/api/recipes*', async r=>{
  const req=r.request();
  if(req.method()==='GET') return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({recipes:store})});
  if(req.method()==='POST'){
    posts++;
    if(!signedIn) return r.fulfill({status:401,contentType:'application/json',body:JSON.stringify({error:'Wrong key.'})});
    const rec=JSON.parse(req.postData());
    store=store.map(x=>x.id===rec.id?{...rec,addedAt:x.addedAt}:x);
    return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({saved:rec.id})});
  }
  return r.fulfill({status:405,body:'{}'});
});

await page.goto(BASE+'/recipe/test-soup');
await page.waitForSelector('h1');
const edit=page.getByRole('button',{name:'Edit recipe'});
ok('edit button on the recipe page', await edit.count()===1);

await edit.click();
await page.waitForSelector('form');
ok('form opens prefilled with the title', await page.getByLabel('Title').inputValue()==='Test Soup');
ok('time prefilled', await page.getByLabel('Time (minutes)').inputValue()==='20');
ok('ingredient prefilled', await page.getByRole('textbox',{name:'Ingredient 1',exact:true}).inputValue()==='stock');
ok('step prefilled', await page.getByRole('textbox',{name:'Step 1',exact:true}).inputValue()==='Simmer.');
ok('existing tag is toggled on', await page.getByRole('button',{name:'dinner',exact:true}).getAttribute('aria-pressed')==='true');
ok('no ID field to rename the recipe', await page.getByLabel('ID (slug)').count()===0);
await page.screenshot({path:'tests/browser/screenshots/edit-form.png',fullPage:true});

// cancelling changes nothing
await page.getByLabel('Title').fill('Discarded');
await page.getByRole('button',{name:'Cancel'}).click();
await page.waitForSelector('h1:has-text("Test Soup")');
ok('cancel returns to the recipe untouched', posts===0 && store[0].title==='Test Soup');

// edit for real
await edit.click();
await page.waitForSelector('form');
await page.getByLabel('Title').fill('Better Soup');
await page.getByLabel('Servings').fill('6');
await page.getByRole('textbox',{name:'Quantity 1',exact:true}).fill('3');
await page.getByRole('button',{name:'vegan',exact:true}).click();
await page.getByRole('button',{name:'Add step'}).click();
await page.getByRole('textbox',{name:'Step 2',exact:true}).fill('Season.');
await page.getByRole('button',{name:'Save changes'}).click();

// not signed in: asks for the key rather than failing
await page.waitForSelector('#catalog-key');
ok('asks for the key when not signed in', await page.getByLabel('Catalog key').count()===1);
ok('nothing stored yet', store[0].title==='Test Soup');

await page.getByLabel('Catalog key').fill('nope');
await page.getByRole('button',{name:'Save',exact:true}).click();
await page.waitForSelector('[data-sonner-toast]');
ok('wrong key is reported', (await page.textContent('[data-sonner-toast]')).includes('Wrong key'));
ok('still editing', await page.getByLabel('Title').inputValue()==='Better Soup');

await page.getByLabel('Catalog key').fill(KEY);
await page.getByRole('button',{name:'Save',exact:true}).click();
await page.waitForSelector('form',{state:'detached'});
await page.waitForSelector('h1:has-text("Better Soup")');
ok('back on the recipe page with the new title', true);
const saved=store.find(x=>x.id==='test-soup');
ok('same id, so it replaced rather than duplicated', store.length===2 && !!saved, store.map(r=>r.id));
ok('fields saved', saved.title==='Better Soup' && saved.servings===6 && saved.time===20, saved);
ok('ingredient qty is a number again', saved.ingredients[0].qty===3 && saved.ingredients[0].name==='stock', saved.ingredients);
ok('tags kept and extended', saved.tags.includes('dinner') && saved.tags.includes('vegan'), saved.tags);
ok('steps and notes saved', saved.steps.join('|')==='Simmer.|Season.' && saved.notes[0]==='Good with bread.', saved);

// signed in now: a second edit goes straight through
const before=posts;
await page.getByRole('button',{name:'Edit recipe'}).click();
await page.waitForSelector('form');
await page.getByLabel('Title').fill('Best Soup');
await page.getByRole('button',{name:'Save changes'}).click();
await page.waitForSelector('h1:has-text("Best Soup")');
ok('no key prompt the second time', posts===before+1 && await page.getByLabel('Catalog key').count()===0);

ok('no page errors', errors.length===0, errors);
await b.close();
