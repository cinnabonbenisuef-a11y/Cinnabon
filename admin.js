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
 $("adminCategories").innerHTML=categories.map(c=>'<div class="admin-row"><strong>'+esc(c.name)+'</strong><div class="row-actions"><button class="small-btn" data-edit-cat="'+c.id+'">تعديل</button><button class="small-btn danger" data-del-cat="'+c.id+'">حذف</button></div></div>').join("");
 $("productCategory").innerHTML=categories.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join("");
 $("adminCategories").querySelectorAll("[data-edit-cat]").forEach(b=>b.onclick=()=>editCategory(b.dataset.editCat));
 $("adminCategories").querySelectorAll("[data-del-cat]").forEach(b=>b.onclick=()=>deleteCategory(b.dataset.delCat));
}
$("categoryForm").addEventListener("submit",async e=>{e.preventDefault();const name=new FormData(e.currentTarget).get("name").trim();const {error}=await db.from("categories").insert({name});if(error){alert(error.message);return;}e.currentTarget.reset();await loadCategories();});
async function editCategory(id){const c=categories.find(x=>String(x.id)===String(id));const name=prompt("تعديل اسم القسم:",c?.name||"");if(name===null||!name.trim())return;const {error}=await db.from("categories").update({name:name.trim()}).eq("id",id);if(error)alert(error.message);else loadCategories();}
async function deleteCategory(id){if(!confirm("حذف هذا القسم؟ المنتجات المرتبطة به ستظل موجودة بدون قسم."))return;const {error}=await db.from("categories").delete().eq("id",id);if(error)alert(error.message);else{await loadCategories();await loadProducts();}}
async function loadProducts(){
 const {data,error}=await db.from("products").select("*,categories(name)").order("created_at",{ascending:false});if(error){console.error(error);return;}products=data||[];
 $("adminProducts").innerHTML=products.map(p=>'<div class="admin-row"><div><strong>'+esc(p.name)+'</strong><small>'+esc(p.categories?.name||"بدون قسم")+' · '+Number(p.price).toLocaleString("ar-EG")+' جنيه · '+(p.is_available?"ظاهر":"مخفي")+'</small></div><div class="row-actions"><button class="small-btn" data-edit-product="'+p.id+'">تعديل</button><button class="small-btn danger" data-del-product="'+p.id+'">حذف</button></div></div>').join("");
 $("adminProducts").querySelectorAll("[data-edit-product]").forEach(b=>b.onclick=()=>openProduct(b.dataset.editProduct));
 $("adminProducts").querySelectorAll("[data-del-product]").forEach(b=>b.onclick=()=>deleteProduct(b.dataset.delProduct));
}
$("addProductBtn").onclick=()=>openProduct(null);$("closeDialog").onclick=()=>$("productDialog").close();
function openProduct(id){
 if(!categories.length){alert("أضف قسمًا أولًا.");return;}
 const p=products.find(x=>String(x.id)===String(id));const f=$("productForm");f.reset();f.elements.id.value=p?.id||"";
 $("productDialogTitle").textContent=p?"تعديل منتج":"إضافة منتج";
 f.elements.name.value=p?.name||"";f.elements.category_id.value=p?.category_id||categories[0].id;f.elements.price.value=p?.price??"";f.elements.description.value=p?.description||"";f.elements.product_image.value="";f.elements.is_available.checked=p?.is_available??true;
 $("productDialog").showModal();
}
async function uploadSingleProductImage(productId,file){
 if(!file)return null;
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>8*1024*1024)throw new Error("الصورة لازم تكون JPG أو PNG أو WebP وبحد أقصى 8 ميجابايت.");
 const ext=file.type==="image/jpeg"?"jpg":file.type.split("/")[1];
 const path=productId+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,7)+"."+ext;
 const {error:uploadError}=await db.storage.from("products").upload(path,file,{contentType:file.type,upsert:false});
 if(uploadError)throw uploadError;
 const {data}=db.storage.from("products").getPublicUrl(path);
 const {error:updateError}=await db.from("products").update({image_url:data.publicUrl}).eq("id",productId);
 if(updateError)throw updateError;
 return data.publicUrl;
}
$("productForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const f=e.currentTarget,d=new FormData(f),id=d.get("id"),file=f.elements.product_image.files[0]||null;
 const payload={name:d.get("name").trim(),category_id:Number(d.get("category_id")),price:Number(d.get("price")),description:d.get("description")||"",is_available:f.elements.is_available.checked};
 if(file&&(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>8*1024*1024)){msg("productMessage","الصورة لازم تكون JPG أو PNG أو WebP وبحد أقصى 8 ميجابايت.");return;}
 const saveButton=f.querySelector('button[type="submit"],button:not([type])');
 if(saveButton)saveButton.disabled=true;
 msg("productMessage","جارٍ حفظ المنتج"+(file?" ورفع الصورة...":"..."));
 let productId=id;
 try{
  if(id){
   const {error}=await db.from("products").update(payload).eq("id",id);
   if(error)throw error;
  }else{
   const {data,error}=await db.from("products").insert(payload).select("id").single();
   if(error)throw error;
   productId=data.id;
  }
  if(file)await uploadSingleProductImage(productId,file);
  $("productDialog").close();
  await loadProducts();
 }catch(error){
  msg("productMessage","تعذر إكمال الحفظ: "+(error.message||"خطأ غير معروف")+(productId&&!id?" — قد يكون المنتج اتسجل بالفعل؛ راجع قائمة المنتجات.":""));
 }finally{if(saveButton)saveButton.disabled=false;}
});
async function deleteProduct(id){if(!confirm("هل تريد حذف المنتج نهائيًا؟"))return;const {error}=await db.from("products").delete().eq("id",id);if(error)alert(error.message);else loadProducts();}
async function loadSettings(){const {data,error}=await db.from("site_settings").select("*").eq("id",1).single();if(error){msg("settingsMessage",error.message);return;}const f=$("settingsForm");f.elements.whatsapp_number.value=data.whatsapp_number;f.elements.phone_number.value=data.phone_number;}
$("settingsForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const {error}=await db.from("site_settings").update({whatsapp_number:f.get("whatsapp_number").trim(),phone_number:f.get("phone_number").trim(),updated_at:new Date().toISOString()}).eq("id",1);msg("settingsMessage",error?"تعذر حفظ الإعدادات: "+error.message:"تم حفظ الإعدادات بنجاح.");});
$("changePasswordForm").addEventListener("submit",async e=>{e.preventDefault();const f=e.currentTarget,old=f.elements.current_password.value,next=f.elements.new_password.value,confirmPassword=f.elements.confirm_password.value;const {data,error}=await db.auth.getUser();if(error||!data.user){msg("passwordMessage","انتهت الجلسة. سجّل الدخول مرة أخرى.");return;}if(next.length<6){msg("passwordMessage","كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف.");return;}if(next!==confirmPassword){msg("passwordMessage","تأكيد كلمة المرور غير مطابق.");return;}const {error:verifyError}=await db.auth.signInWithPassword({email:ADMIN_EMAIL,password:old});if(verifyError){msg("passwordMessage","كلمة المرور الحالية غير صحيحة.");return;}const {error:updateError}=await db.auth.updateUser({password:next});msg("passwordMessage",updateError?"تعذر تغيير كلمة المرور: "+updateError.message:"تم تغيير كلمة المرور بنجاح.");if(!updateError)f.reset();});

$("uploadProductImagesBtn").addEventListener("click", async () => {
  const input = $("productImagesInput");
  const files = Array.from(input.files || []);
  const status = $("imageUploadMessage");
  const results = $("imageUploadResults");
  if (!files.length) { status.textContent = "اختار الصور الأول."; return; }
  const { data: authData } = await db.auth.getUser();
  if (!authData?.user || authData.user.id !== "1738a336-1791-49e3-a9e9-0aac79bdc6f8") {
    status.textContent = "لازم تسجل الدخول بحساب إدارة Cinnabon الأساسي.";
    return;
  }
  $("uploadProductImagesBtn").disabled = true;
  let done = 0, failed = 0;
  results.innerHTML = "";
  for (const file of files) {
    const match = file.name.match(/^(\d+)\.(jpe?g|png|webp)$/i);
    if (!match) {
      failed++;
      results.insertAdjacentHTML("beforeend", '<div class="admin-row">تخطي ' + esc(file.name) + ' — اسم الملف لازم يكون رقم المنتج مع الامتداد.</div>');
      continue;
    }
    const product = products.find(p => String(p.id) === match[1]);
    if (!product) {
      failed++;
      results.insertAdjacentHTML("beforeend", '<div class="admin-row">المنتج رقم ' + esc(match[1]) + ' غير موجود.</div>');
      continue;
    }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 8 * 1024 * 1024) {
      failed++;
      results.insertAdjacentHTML("beforeend", '<div class="admin-row">' + esc(product.name) + ' — الصورة لازم تكون JPG أو PNG أو WebP وبحد أقصى 8 ميجابايت.</div>');
      continue;
    }
    const ext = match[2].toLowerCase().replace("jpeg", "jpg");
    const path = match[1] + "-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) + "." + ext;
    const { error: uploadError } = await db.storage.from("products").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) {
      failed++;
      results.insertAdjacentHTML("beforeend", '<div class="admin-row">' + esc(product.name) + ' — فشل رفع الملف: ' + esc(uploadError.message) + '</div>');
      continue;
    }
    const { data: publicData } = db.storage.from("products").getPublicUrl(path);
    const { error: updateError } = await db.from("products").update({ image_url: publicData.publicUrl }).eq("id", product.id);
    if (updateError) {
      failed++;
      results.insertAdjacentHTML("beforeend", '<div class="admin-row">' + esc(product.name) + ' — الصورة اترفعت لكن ربطها فشل: ' + esc(updateError.message) + '</div>');
      continue;
    }
    done++;
    results.insertAdjacentHTML("beforeend", '<div class="admin-row">تم رفع وربط صورة: ' + esc(product.name) + '</div>');
  }
  status.textContent = "انتهى الرفع: " + done + " ناجح، " + failed + " لم يكتمل.";
  $("uploadProductImagesBtn").disabled = false;
  await loadProducts();
});

function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
checkSession();