const db=window.cinnabonSupabase, $=id=>document.getElementById(id);
const ADMIN_EMAIL="owner@cinnabon.internal";
let currentUser=null,categories=[],products=[];
const msg=(id,text)=>$(id).textContent=text;
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();msg("loginMessage","جارٍ التحقق...");const password=new FormData(e.currentTarget).get("password");const {data,error}=await db.auth.signInWithPassword({email:ADMIN_EMAIL,password});if(error){msg("loginMessage","كلمة المرور غير صحيحة أو لم يتم تفعيل حساب الإدارة بعد.");return;}currentUser=data.user;await enterDashboard();});
async function enterDashboard(){
 const {data:member,error}=await db.from("admins").select("user_id").eq("user_id",currentUser.id).maybeSingle();
 if(error||!member){await db.auth.signOut();currentUser=null;msg("loginMessage","حساب الإدارة غير مفعّل. راجع إعداد الحساب الأول مرة في Supabase.");return;}
 $("loginPanel").classList.add("hidden");$("dashboard").classList.remove("hidden");await Promise.all([loadProducts(),loadCategories(),loadSettings()]);
}
async function checkSession(){const {data}=await db.auth.getSession();if(data.session){currentUser=data.session.user;await enterDashboard();}}
$("logoutBtn").addEventListener("click",async()=>{await db.auth.signOut();location.reload();});
document.querySelectorAll(".tab[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll(".tab[data-tab]").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".tab-panel").forEach(x=>x.classList.toggle("hidden",x.id!==b.dataset.tab));}));
async function loadCategories(){
 const {data,error}=await db.from("categories").select("*").order("sort_order");if(error){console.error(error);return;}categories=data||[];
 $("adminCategories").innerHTML=categories.map((c,i)=>'<div class="admin-row category-sort-row" draggable="true" data-category-row="'+c.id+'"><span class="category-drag-handle" title="اسحب لترتيب القسم">☷</span><strong>'+esc(c.name)+'</strong><div class="row-actions"><button class="small-btn" data-move-cat="-1" data-id="'+c.id+'" aria-label="تحريك لأعلى" '+(i===0?'disabled':'')+'>↑</button><button class="small-btn" data-move-cat="1" data-id="'+c.id+'" aria-label="تحريك لأسفل" '+(i===categories.length-1?'disabled':'')+'>↓</button><button class="small-btn" data-edit-cat="'+c.id+'">تعديل</button><button class="small-btn danger" data-del-cat="'+c.id+'">حذف</button></div></div>').join("");
 $("productCategory").innerHTML=categories.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("");
 const selectedFilter=$("productCategoryFilter").value;
 $("productCategoryFilter").innerHTML='<option value="">كل الأقسام</option>'+categories.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("");
 if(categories.some(c=>String(c.id)===String(selectedFilter)))$("productCategoryFilter").value=selectedFilter;
 if(typeof renderAdminProducts==="function")renderAdminProducts();
 $("adminCategories").querySelectorAll("[data-edit-cat]").forEach(b=>b.onclick=()=>editCategory(b.dataset.editCat));
 $("adminCategories").querySelectorAll("[data-del-cat]").forEach(b=>b.onclick=()=>deleteCategory(b.dataset.delCat));
 $("adminCategories").querySelectorAll("[data-move-cat]").forEach(b=>b.onclick=()=>moveCategory(b.dataset.id,Number(b.dataset.moveCat)));
 wireCategoryDrag();
}
$("categoryForm").addEventListener("submit",async e=>{e.preventDefault();const name=new FormData(e.currentTarget).get("name").trim();const {error}=await db.from("categories").insert({name,sort_order:categories.length?Math.max(...categories.map(c=>Number(c.sort_order)||0))+10:10});if(error){alert(error.message);return;}e.currentTarget.reset();await loadCategories();});
let categoryDragId=null,categoryOrderSaving=false;
function wireCategoryDrag(){
 const host=$("adminCategories");
 host.querySelectorAll("[data-category-row]").forEach(row=>{
  const handle=row.querySelector(".category-drag-handle");
  if(!handle)return;
  handle.setAttribute("role","button");
  handle.setAttribute("aria-label","اضغط واسحب لترتيب القسم");
  handle.addEventListener("pointerdown",e=>{
   if(e.pointerType==="mouse"&&e.button!==0)return;
   if(categoryOrderSaving)return;
   e.preventDefault();
   const draggedId=row.dataset.categoryRow;
   let targetId=draggedId,moved=false,scrollFrame=0,scrollDirection=0;
   handle.setPointerCapture(e.pointerId);
   row.classList.add("dragging");
   const stopAutoScroll=()=>{if(scrollFrame)cancelAnimationFrame(scrollFrame);scrollFrame=0;scrollDirection=0;};
   const autoScroll=()=>{if(!scrollDirection)return;window.scrollBy(0,scrollDirection*12);scrollFrame=requestAnimationFrame(autoScroll);};
   const onMove=ev=>{
    ev.preventDefault();
    const y=ev.clientY,h=window.innerHeight;
    // Auto-scroll starts once the finger enters the middle 10% band near either half of the screen.
    const nextDirection=y>h*.55?1:y<h*.45?-1:0;
    if(nextDirection!==scrollDirection){stopAutoScroll();scrollDirection=nextDirection;if(scrollDirection)scrollFrame=requestAnimationFrame(autoScroll);}
    const hit=document.elementFromPoint(ev.clientX,ev.clientY);
    const target=hit?.closest("[data-category-row]");
    host.querySelectorAll(".drag-over").forEach(x=>x.classList.remove("drag-over"));
    if(target&&target!==row){targetId=target.dataset.categoryRow;target.classList.add("drag-over");moved=true;}
   };
   const finish=async()=>{
    stopAutoScroll();
    document.removeEventListener("pointermove",onMove);
    document.removeEventListener("pointerup",onUp);
    document.removeEventListener("pointercancel",onCancel);
    host.querySelectorAll(".drag-over,.dragging").forEach(x=>x.classList.remove("drag-over","dragging"));
    if(!moved||targetId===draggedId)return;
    const from=categories.findIndex(c=>String(c.id)===String(draggedId)),to=categories.findIndex(c=>String(c.id)===String(targetId));
    if(from<0||to<0)return;
    const next=[...categories],item=next.splice(from,1)[0];next.splice(to,0,item);
    await persistCategoryOrder(next);
   };
   const onUp=()=>finish(),onCancel=()=>finish();
   document.addEventListener("pointermove",onMove,{passive:false});
   document.addEventListener("pointerup",onUp,{once:true});
   document.addEventListener("pointercancel",onCancel,{once:true});
  });
 });
}
async function moveCategory(id,delta){const from=categories.findIndex(c=>String(c.id)===String(id)),to=from+delta;if(from<0||to<0||to>=categories.length||categoryOrderSaving)return;const next=[...categories],moved=next.splice(from,1)[0];next.splice(to,0,moved);await persistCategoryOrder(next);}
async function persistCategoryOrder(next){
 if(categoryOrderSaving)return;categoryOrderSaving=true;
 $("adminCategories").classList.add("saving-order");
 try{
  for(let i=0;i<next.length;i++){const {error}=await db.from("categories").update({sort_order:(i+1)*10}).eq("id",next[i].id);if(error)throw error;}
  categories=next.map((c,i)=>({...c,sort_order:(i+1)*10}));
  await loadCategories();
 }catch(error){alert("تعذر حفظ ترتيب الأقسام: "+(error.message||"خطأ غير معروف"));await loadCategories();}
 finally{categoryOrderSaving=false;$("adminCategories").classList.remove("saving-order");}
}
async function editCategory(id){const c=categories.find(x=>String(x.id)===String(id));const name=prompt("تعديل اسم القسم:",c?.name||"");if(name===null||!name.trim())return;const {error}=await db.from("categories").update({name:name.trim()}).eq("id",id);if(error)alert(error.message);else loadCategories();}
async function deleteCategory(id){if(!confirm("حذف هذا القسم؟ المنتجات المرتبطة به ستظل موجودة بدون قسم."))return;const {error}=await db.from("categories").delete().eq("id",id);if(error)alert(error.message);else{await loadCategories();await loadProducts();}}
async function loadProducts(){
 const {data,error}=await db.from("products").select("*,categories(name)").order("created_at",{ascending:false});if(error){console.error(error);return;}products=data||[];renderAdminProducts();
}
function renderAdminProducts(){
 const query=($("productSearch")?.value||"").trim().toLocaleLowerCase("ar");
 const categoryId=$("productCategoryFilter")?.value||"";
 const filtered=products.filter(p=>(!query||String(p.name||"").toLocaleLowerCase("ar").includes(query))&&(!categoryId||String(p.category_id)===String(categoryId)));
 $("adminProducts").innerHTML=filtered.length?filtered.map(p=>'<div class="admin-row"><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.categories?.name||"بدون قسم")+' · '+Number(p.price).toLocaleString("ar-EG")+' جنيه · '+(p.is_available?"ظاهر":"مخفي")+'</small></div><div class="row-actions"><button class="small-btn" data-edit-product="'+p.id+'">تعديل</button><button class="small-btn danger" data-del-product="'+p.id+'">حذف</button></div></div>').join(""):'<p class="form-message">لا توجد منتجات مطابقة للبحث أو الفلترة.</p>';
 $("adminProducts").querySelectorAll("[data-edit-product]").forEach(b=>b.onclick=()=>openProduct(b.dataset.editProduct));
 $("adminProducts").querySelectorAll("[data-del-product]").forEach(b=>b.onclick=()=>deleteProduct(b.dataset.delProduct));
}
$("productSearch").addEventListener("input",renderAdminProducts);
$("productCategoryFilter").addEventListener("change",renderAdminProducts);
$("toggleProductFilters").addEventListener("click",()=>{const panel=$("productFilterPanel"),opening=panel.classList.contains("hidden");panel.classList.toggle("hidden",!opening);$("toggleProductFilters").setAttribute("aria-expanded",String(opening));});
$("clearProductFilters").addEventListener("click",()=>{$("productSearch").value="";$("productCategoryFilter").value="";renderAdminProducts();});
$("addProductBtn").onclick=()=>openProduct(null);$("closeDialog").onclick=()=>$("productDialog").close();
function openProduct(id){
 if(!categories.length){alert("أضف قسمًا أولًا.");return;}
 const p=products.find(x=>String(x.id)===String(id));const f=$("productForm");f.reset();
 // Clear any previous save/error status whenever a fresh add/edit dialog is opened.
 msg("productMessage","");
 const saveButton=f.querySelector('button[type="submit"],button:not([type])');
 if(saveButton){saveButton.disabled=false;saveButton.textContent="حفظ المنتج";}
 f.elements.id.value=p?.id||"";
 $("productDialogTitle").textContent=p?"تعديل منتج":"إضافة منتج";
 f.elements.name.value=p?.name||"";f.elements.category_id.value=p?.category_id||categories[0].id;f.elements.price.value=p?.price??"";f.elements.description.value=p?.description||"";f.elements.product_image.value="";f.elements.is_available.checked=p?.is_available??true;$("productImagePreview").innerHTML=p?.image_url?'<img src="'+esc(p.image_url)+'" alt="الصورة الحالية" style="max-width:150px;max-height:120px;object-fit:contain;border-radius:10px">':"";
 $("productDialog").showModal();
}
async function uploadSingleProductImage(productId,file){
 if(!file)return null;
 if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.size>5*1024*1024)throw new Error("الصورة لازم تكون JPG أو PNG أو WebP أو GIF وبحد أقصى 5 ميجابايت.");
 const bytes=new Uint8Array(await file.arrayBuffer());
 let binary="";
 for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 let timeoutId;
 const uploadRequest=db.functions.invoke("product-image-upload",{body:{product_id:String(productId),file_name:file.name,content_type:file.type,file_base64:btoa(binary)}});
 let result;
 try{
  result=await Promise.race([uploadRequest,new Promise((_,reject)=>{timeoutId=setTimeout(()=>reject(new Error("انتهت مهلة رفع الصورة بعد 30 ثانية. المنتج محفوظ؛ أعد رفع الصورة من تعديل المنتج.")),30000);})]);
 }finally{if(timeoutId)clearTimeout(timeoutId);}
 const {data,error}=result;
 if(error)throw error;
 if(data?.error)throw new Error(data.error);
 if(!data?.success||!data?.image_url)throw new Error("لم يتم استلام تأكيد رفع الصورة.");
 return data.image_url;
}
$("productForm").elements.product_image.addEventListener("change",e=>{
 const file=e.target.files[0],preview=$("productImagePreview");
 if(!file){preview.innerHTML="";return;}
 if(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.size>5*1024*1024){preview.textContent="صيغة أو حجم الصورة غير مناسب.";return;}
 const url=URL.createObjectURL(file);
 preview.innerHTML='<img src="'+url+'" alt="معاينة صورة المنتج" style="max-width:150px;max-height:120px;object-fit:contain;border-radius:10px">';
});
$("productForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const f=e.currentTarget,d=new FormData(f),id=d.get("id"),file=f.elements.product_image.files[0]||null;
 const payload={name:d.get("name").trim(),category_id:Number(d.get("category_id")),price:Number(d.get("price")),description:d.get("description")||"",is_available:f.elements.is_available.checked};
 if(file&&(!/^image\/(jpeg|png|webp|gif)$/.test(file.type)||file.size>5*1024*1024)){msg("productMessage","الصورة لازم تكون JPG أو PNG أو WebP أو GIF وبحد أقصى 5 ميجابايت.");return;}
 const saveButton=f.querySelector('button[type="submit"],button:not([type])');
 if(saveButton){saveButton.disabled=true;saveButton.textContent="جارٍ الحفظ...";}
 msg("productMessage","جارٍ حفظ المنتج"+(file?" ورفع الصورة...":"..."));
 let productId=id;
 try{
  if(id){
   const {error}=await db.from("products").update(payload).eq("id",id);
   if(error)throw error;
  }else{
   const {data,error}=await db.from("products").insert(payload).select("id").single();
   if(error)throw error;
   productId=data.id;f.elements.id.value=productId;
  }
  if(file)await uploadSingleProductImage(productId,file);
  $("productDialog").close();
  await loadProducts();
 }catch(error){
  let detail=error.message||"خطأ غير معروف";
  if(error.context&&typeof error.context.json==="function"){
   try{const body=await error.context.json();detail=body.error||body.message||body.details||detail;}catch(_){}
  }
  msg("productMessage","تعذر رفع الصورة: "+detail+(productId?" — بيانات المنتج محفوظة؛ افتح تعديل المنتج وأعد رفع الصورة دون إنشاء منتج جديد.":""));
 }finally{if(saveButton){saveButton.disabled=false;saveButton.textContent="حفظ المنتج";}}
});
async function deleteProduct(id){if(!confirm("هل تريد حذف المنتج نهائيًا؟"))return;const {error}=await db.from("products").delete().eq("id",id);if(error)alert(error.message);else loadProducts();}
async function loadSettings(){const {data,error}=await db.from("site_settings").select("*").eq("id",1).single();if(error){msg("settingsMessage",error.message);return;}const f=$("settingsForm");f.elements.whatsapp_number.value=data.whatsapp_number;f.elements.phone_number.value=data.phone_number;}
$("settingsForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const {error}=await db.from("site_settings").update({whatsapp_number:f.get("whatsapp_number").trim(),phone_number:f.get("phone_number").trim(),updated_at:new Date().toISOString()}).eq("id",1);msg("settingsMessage",error?"تعذر حفظ الإعدادات: "+error.message:"تم حفظ الإعدادات بنجاح.");});
$("changePasswordForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,old=f.elements.current_password.value,next=f.elements.new_password.value,confirmPassword=f.elements.confirm_password.value;const {data,error}=await db.auth.getUser();if(error||!data.user){msg("passwordMessage","انتهت الجلسة. سجّل الدخول مرة أخرى.");return;}if(next.length<6){msg("passwordMessage","كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف.");return;}if(next!==confirmPassword){msg("passwordMessage","تأكيد كلمة المرور غير مطابق.");return;}const {error:verifyError}=await db.auth.signInWithPassword({email:ADMIN_EMAIL,password:old});if(verifyError){msg("passwordMessage","كلمة المرور الحالية غير صحيحة.");return;}const {error:updateError}=await db.auth.updateUser({password:next});msg("passwordMessage",updateError?"تعذر تغيير كلمة المرور: "+updateError.message:"تم تغيير كلمة المرور بنجاح.");if(!updateError)f.reset();});
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
checkSession();