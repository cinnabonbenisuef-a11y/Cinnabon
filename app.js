const db = window.cinnabonSupabase;
const state = { categories: [], products: [], categoryId: "all" };
const el = (id) => document.getElementById(id);
el("year").textContent = new Date().getFullYear();
function safePhone(value){return String(value||"").replace(/[^+0-9]/g,"");}
async function loadSettings(){
  const {data,error}=await db.from("site_settings").select("whatsapp_number,phone_number").eq("id",1).maybeSingle();
  if(error){console.error(error);return;}
  const wa=safePhone(data?.whatsapp_number||"+201515899765"), phone=safePhone(data?.phone_number||"+201515899765");
  el("whatsappLink").href="https://wa.me/"+wa.replace(/^\+/,"");
  el("phoneLink").href="tel:"+phone;
}
async function loadCatalog(){
  const [cats,prods]=await Promise.all([
    db.from("categories").select("id,name,sort_order").eq("is_active",true).order("sort_order"),
    db.from("products").select("id,category_id,name,description,price,image_url").eq("is_available",true).order("sort_order")
  ]);
  if(cats.error||prods.error){el("products").innerHTML='<p class="empty">تعذر تحميل المنتجات حاليًا. حاول تحديث الصفحة.</p>';console.error(cats.error,prods.error);return;}
  state.categories=cats.data||[];state.products=prods.data||[];
  renderCategories();renderProducts();
}
function renderCategories(){
  const items=[{id:"all",name:"كل المنتجات"},...state.categories];
  el("categories").innerHTML=items.map(c=>'<button class="category-chip '+(String(state.categoryId)===String(c.id)?"active":"")+'" data-category="'+c.id+'">'+escapeHtml(c.name)+'</button>').join("");
  el("categories").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{state.categoryId=b.dataset.category;renderCategories();renderProducts();}));
}
function renderProducts(){
  const offersCategory=state.categories.find(c=>String(c.name||"").trim()==="العروض");
  const list=state.categoryId==="all"
    ?state.products.filter(p=>!offersCategory||String(p.category_id)!==String(offersCategory.id))
    :state.products.filter(p=>String(p.category_id)===String(state.categoryId));
  el("emptyState").classList.toggle("hidden",list.length!==0);
  el("products").innerHTML=list.map(p=>'<article class="product-card">'+(p.image_url?'<img loading="lazy" src="'+escapeAttr(p.image_url)+'" alt="'+escapeAttr(p.name)+'">':'<div class="product-placeholder">✧</div>')+'<div class="product-info"><h3>'+escapeHtml(p.name)+'</h3><p>'+escapeHtml(p.description||"")+'</p><div class="price">'+Number(p.price).toLocaleString("ar-EG",{maximumFractionDigits:2})+' جنيه</div></div></article>').join("");
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function escapeAttr(v){return escapeHtml(v);}
loadSettings();loadCatalog();