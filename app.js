import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// Вставьте URL проекта и anon/publishable key из Supabase → Project Settings → API.
const SUPABASE_URL = "https://uyawnyawglmwqzkunwqt.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_F3XEPALuJGi6hEc0IIQYQQ_R5FmX0ot";
const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("ВСТАВЬТЕ") && SUPABASE_ANON_KEY.length > 30 && !SUPABASE_ANON_KEY.includes("ВСТАВЬТЕ");
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

let currentUser = null, myProfile = null, profiles = [], savedIds = new Set(), conversations = [], activeConversation = null, authMode = "login";
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function toast(msg){const t=$("toast");t.textContent=msg;t.classList.add("show");setTimeout(()=>t.classList.remove("show"),2800)}
function showModal(id){$(id).classList.add("open");$(id).setAttribute("aria-hidden","false")}
function closeModal(id){$(id).classList.remove("open");$(id).setAttribute("aria-hidden","true")}
function initials(name="С"){return name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase()}
function dateLabel(value){if(!value)return "";const d=new Date(value);return d.toLocaleDateString("ru-RU",{day:"numeric",month:"long"})}
function configuredNotice(){if(!configured)toast("Сначала подключите проект Supabase — инструкция есть в README.md")}
function setView(name){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));document.querySelectorAll(".nav-link").forEach(v=>v.classList.toggle("active",v.dataset.view===name));$("view-"+name).classList.add("active");document.querySelector(".main-nav").classList.remove("open");if(name==="messages")loadConversations();if(name==="events")loadEvents();if(name==="saved")renderSaved()}
document.querySelectorAll(".nav-link").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
$("mobile-menu").onclick=()=>document.querySelector(".main-nav").classList.toggle("open");
$("hero-browse").onclick=()=>$("view-discover").scrollIntoView({behavior:"smooth"});
$("hero-create").onclick=$("create-profile-cta").onclick=()=>currentUser?openProfile():showModal("auth-modal");
$("auth-open").onclick=()=>showModal("auth-modal");$("profile-open").onclick=()=>openProfile();
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>closeModal(b.dataset.close)));
$("auth-switch").onclick=()=>{authMode=authMode==="login"?"signup":"login";$("auth-title").textContent=authMode==="login"?"Войти в сообщество":"Создать аккаунт";$("auth-submit").textContent=authMode==="login"?"Войти":"Зарегистрироваться";$("auth-switch-label").textContent=authMode==="login"?"Уже есть аккаунт?":"Уже зарегистрированы?";$("auth-switch").textContent=authMode==="login"?"Войти":"Войти";$("auth-message").textContent=""};
$("auth-form").onsubmit=async e=>{e.preventDefault();if(!supabase)return configuredNotice();const email=$("auth-email").value.trim(),password=$("auth-password").value;const btn=$("auth-submit");btn.disabled=true;try{let result=authMode==="signup"?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(authMode==="signup"&&!result.data.session){$("auth-message").textContent="Проверьте почту и подтвердите регистрацию, затем войдите.";return}closeModal("auth-modal");await refreshSession();toast(authMode==="signup"?"Аккаунт создан. Заполните анкету.":"Вы вошли в сообщество.");if(!myProfile)openProfile()}catch(err){$("auth-message").textContent=err.message||"Не удалось выполнить вход"}finally{btn.disabled=false}};
async function refreshSession(){if(!supabase)return;const {data}=await supabase.auth.getSession();currentUser=data.session?.user||null;await updateAccount();if(currentUser){await loadMyProfile();await loadSaved()}else{myProfile=null;savedIds.clear()}await loadProfiles()}
async function updateAccount(){$("user-label").textContent=currentUser?(myProfile?.name||currentUser.email):"Гость";$("auth-open").hidden=!!currentUser;$("profile-open").hidden=!currentUser}
async function loadMyProfile(){const {data,error}=await supabase.from("profiles").select("*").eq("id",currentUser.id).maybeSingle();if(error)console.error(error);myProfile=data||null;await updateAccount()}
function openProfile(){if(!currentUser){showModal("auth-modal");return}const p=myProfile||{};$("p-name").value=p.name||"";$("p-city").value=p.city||"";$("p-instrument").value=p.instrument||"";$("p-education").value=p.education||"ДМШ";$("p-school").value=p.school||"";$("p-experience").value=p.experience||"";$("p-genre").value=p.genre||"Классика";$("p-goal").value=p.goal||"Открыт(а) к предложениям";$("p-bio").value=p.bio||"";$("p-links").value=p.links||"";$("p-open").checked=p.is_open!==false;showModal("profile-modal")}
$("profile-form").onsubmit=async e=>{e.preventDefault();if(!supabase)return configuredNotice();const payload={id:currentUser.id,name:$("p-name").value.trim(),city:$("p-city").value.trim(),instrument:$("p-instrument").value,education:$("p-education").value,school:$("p-school").value.trim(),experience:$("p-experience").value.trim(),genre:$("p-genre").value,goal:$("p-goal").value,bio:$("p-bio").value.trim(),links:$("p-links").value.trim(),is_open:$("p-open").checked,updated_at:new Date().toISOString()};try{const {error}=await supabase.from("profiles").upsert(payload);if(error)throw error;myProfile=payload;closeModal("profile-modal");await updateAccount();await loadProfiles();toast("Анкета сохранена");}catch(err){$("profile-message").textContent=err.message}};
async function loadProfiles(){if(!supabase){renderProfiles([]);return}let q=supabase.from("profiles").select("*").eq("is_open",true).order("updated_at",{ascending:false}).limit(100);const text=$("search-text").value.trim();const inst=$("filter-instrument").value;const genre=$("filter-genre").value;const city=$("filter-city").value.trim();if(inst)q=q.eq("instrument",inst);if(genre)q=q.eq("genre",genre);if(city)q=q.ilike("city",`%${city}%`);if(text)q=q.or(`name.ilike.%${text}%,instrument.ilike.%${text}%,city.ilike.%${text}%,bio.ilike.%${text}%`);const {data,error}=await q;if(error){console.error(error);$("musicians-grid").innerHTML=`<div class="empty-state"><h3>Не удалось загрузить каталог</h3><p>${esc(error.message)}</p></div>`;return}profiles=data||[];renderProfiles(profiles)}
$("apply-filters").onclick=loadProfiles;$("search-text").addEventListener("keydown",e=>{if(e.key==="Enter")loadProfiles()});
function card(p){const saved=savedIds.has(p.id);return `<article class="musician-card"><div class="card-top"><div class="person-avatar">${esc(initials(p.name))}</div><div><h3 class="person-name">${esc(p.name)}</h3><div class="person-sub">${esc(p.city)} · ${esc(p.instrument)}</div></div><button class="heart ${saved?"saved":""}" data-save="${esc(p.id)}" title="В избранное">${saved?"♥":"♡"}</button></div><div class="tag-row"><span class="tag">${esc(p.genre||"Музыка")}</span><span class="tag">${esc(p.education||"")}</span><span class="tag">${esc(p.goal||"")}</span></div><p class="card-bio">${esc(p.bio||"Пока не добавил(а) описание.")}</p><div class="card-foot"><span>${esc(p.experience||"Открыт(а) к знакомствам")}</span><button class="small-action" data-message="${esc(p.id)}">Написать ↗</button></div></article>`}
function renderProfiles(list){$("results-count").textContent=`${list.length} ${list.length===1?"музыкант":list.length>1&&list.length<5?"музыканта":"музыкантов"}`;if(!list.length){$("musicians-grid").innerHTML='<div class="empty-state"><div class="empty-icon">♫</div><h3>Пока никого не нашли</h3><p>Попробуйте изменить фильтры или вернитесь позже — сообщество растёт.</p></div>';return}$("musicians-grid").innerHTML=list.map(card).join("");bindCards($("musicians-grid"))}
function bindCards(container){container.querySelectorAll("[data-save]").forEach(b=>b.onclick=()=>toggleSaved(b.dataset.save));container.querySelectorAll("[data-message]").forEach(b=>b.onclick=()=>startChat(b.dataset.message))}
async function loadSaved(){if(!supabase||!currentUser)return;const {data}=await supabase.from("favorites").select("profile_id").eq("user_id",currentUser.id);savedIds=new Set((data||[]).map(x=>x.profile_id))}
async function toggleSaved(id){if(!currentUser){showModal("auth-modal");return}if(savedIds.has(id)){const {error}=await supabase.from("favorites").delete().eq("profile_id",id).eq("user_id",currentUser.id);if(error)return toast(error.message);savedIds.delete(id)}else{const {error}=await supabase.from("favorites").insert({user_id:currentUser.id,profile_id:id});if(error)return toast(error.message);savedIds.add(id)}renderProfiles(profiles);renderSaved()}
async function renderSaved(){if(!currentUser){$("saved-grid").innerHTML='<div class="empty-state"><h3>Войдите в сообщество</h3><p>Избранное доступно после входа.</p></div>';return}await loadSaved();const list=profiles.filter(p=>savedIds.has(p.id));$("saved-grid").innerHTML=list.length?list.map(card).join(""):'<div class="empty-state"><h3>Ваш список пока пуст</h3><p>Нажмите на сердечко в анкете музыканта, чтобы сохранить его здесь.</p></div>';bindCards($("saved-grid"))}
async function startChat(otherId){if(!currentUser){showModal("auth-modal");return}if(otherId===currentUser.id)return toast("Это ваша анкета.");const {data,error}=await supabase.rpc("start_conversation",{other_user_id:otherId});if(error)return toast(error.message);activeConversation=data;setView("messages");await loadConversations();await openConversation(data)}
async function loadConversations(){if(!supabase||!currentUser){$("conversation-list").innerHTML='<div class="muted">Войдите, чтобы увидеть переписки.</div>';return}const {data,error}=await supabase.from("conversation_members").select("conversation_id, conversations(id, updated_at)").eq("user_id",currentUser.id);if(error){$("conversation-list").innerHTML=`<div class="muted">${esc(error.message)}</div>`;return}const ids=(data||[]).map(x=>x.conversation_id);if(!ids.length){$("conversation-list").innerHTML='<div class="muted">Пока нет диалогов. Найдите музыканта и нажмите «Написать».</div>';return}const {data:members}=await supabase.from("conversation_members").select("conversation_id,user_id,profiles(name)").in("conversation_id",ids).neq("user_id",currentUser.id);conversations=(data||[]).map(c=>({...c,other:(members||[]).find(m=>m.conversation_id===c.conversation_id)}));$("conversation-list").innerHTML=conversations.map(c=>`<button class="conversation-item ${activeConversation===c.conversation_id?"active":""}" data-conv="${c.conversation_id}"><div class="person-avatar">${esc(initials(c.other?.profiles?.name||"М"))}</div><div><strong>${esc(c.other?.profiles?.name||"Музыкант")}</strong><small>Открыть переписку</small></div></button>`).join("");$("conversation-list").querySelectorAll("[data-conv]").forEach(b=>b.onclick=()=>openConversation(b.dataset.conv))}
async function openConversation(id){activeConversation=id;const c=conversations.find(x=>x.conversation_id===id);$("chat-title").textContent=c?.other?.profiles?.name||"Переписка";$("chat-placeholder").hidden=true;$("chat-content").hidden=false;await loadMessages()}
async function loadMessages(){if(!activeConversation)return;const {data,error}=await supabase.from("messages").select("*").eq("conversation_id",activeConversation).order("created_at");if(error)return toast(error.message);$("chat-messages").innerHTML=(data||[]).map(m=>`<div class="bubble ${m.sender_id===currentUser.id?"mine":""}">${esc(m.body)}<time>${new Date(m.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</time></div>`).join("");$("chat-messages").scrollTop=$("chat-messages").scrollHeight}
$("message-form").onsubmit=async e=>{e.preventDefault();if(!currentUser||!activeConversation)return;const body=$("message-input").value.trim();if(!body)return;const {error}=await supabase.from("messages").insert({conversation_id:activeConversation,sender_id:currentUser.id,body});if(error)return toast(error.message);$("message-input").value="";await loadMessages()};
$("event-create").onclick=()=>currentUser?showModal("event-modal"):showModal("auth-modal");
$("event-form").onsubmit=async e=>{e.preventDefault();if(!supabase)return configuredNotice();const payload={user_id:currentUser.id,title:$("e-title").value.trim(),kind:$("e-kind").value,starts_at:new Date($("e-date").value).toISOString(),city:$("e-city").value.trim(),place:$("e-place").value.trim(),description:$("e-description").value.trim()};try{const {error}=await supabase.from("events").insert(payload);if(error)throw error;closeModal("event-modal");$("event-form").reset();await loadEvents();toast("Событие опубликовано")}catch(err){$("event-message").textContent=err.message}};
async function loadEvents(){if(!supabase){return}const {data,error}=await supabase.from("events").select("*, profiles(name,instrument)").gte("starts_at",new Date().toISOString()).order("starts_at").limit(50);if(error){$("events-list").innerHTML=`<div class="empty-state"><h3>Не удалось загрузить афишу</h3><p>${esc(error.message)}</p></div>`;return}if(!data?.length){$("events-list").innerHTML='<div class="empty-state"><div class="empty-icon">♬</div><h3>Пока нет опубликованных событий</h3><p>Создайте событие после входа — пригласите музыкантов на репетицию, джем или концерт.</p></div>';return}$("events-list").innerHTML=data.map(ev=>{const d=new Date(ev.starts_at);return `<article class="event-card"><div class="event-date"><strong>${d.toLocaleDateString("ru-RU",{day:"2-digit"})}</strong><span>${d.toLocaleDateString("ru-RU",{month:"short"})}</span></div><div class="event-info"><div class="event-meta">${esc(ev.kind)} · ${d.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})} · ${esc(ev.city)}</div><h3>${esc(ev.title)}</h3><p>${esc(ev.description||"Подробности уточняйте у организатора.")}</p><p>${esc(ev.place||"Место уточняется")} · Организатор: ${esc(ev.profiles?.name||"Музыкант")}</p></div></article>`}).join("")}
$("auth-open").hidden=false;
if(supabase){supabase.auth.onAuthStateChange(()=>{setTimeout(refreshSession,0)});refreshSession()}else{renderProfiles([]);updateAccount()}
// === ПАНЕЛЬ МОДЕРАЦИИ ===
(async function initAdminModeration() {
  if (!supabase) return;

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return;

  const { data: adminRow } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', session.user.id)
    .maybeSingle();

  if (!adminRow) return;

  const navBtn = document.getElementById('nav-notifications');
  const modal = document.getElementById('admin-modal');
  const listEl = document.getElementById('admin-reports-list');

  if (navBtn) {
    navBtn.style.display = 'inline-block';
    navBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      modal.style.display = 'flex';
      await loadReports();
    });
  }

  async function loadReports() {
    listEl.innerHTML = 'Загрузка...';
    const { data: reports, error } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      listEl.innerHTML = `<p style="color:red;">Ошибка загрузки: ${error.message}</p>`;
      return;
    }

    if (!reports || reports.length === 0) {
      listEl.innerHTML = '<p style="color:#666;">Новых жалоб пока нет.</p>';
      return;
    }

    listEl.innerHTML = reports.map(r => {
      const targetId = r.target_user_id || r.reported_user_id || r.profile_id || '';
      return `
        <div style="border:1px solid #e0e0e0; border-radius:10px; padding:14px; margin-bottom:12px;">
          <div style="font-size:13px; color:#777; margin-bottom:6px;">
            ID нарушителя: <b>${targetId || 'не указан'}</b>
          </div>
          <div style="margin-bottom:12px;"><b>Причина:</b> ${esc(r.reason || r.description || 'Без описания')}</div>
          <div style="display:flex; gap:8px;">
            ${targetId ? `<button onclick="window.adminDeleteProfile('${targetId}', '${r.id}')" style="background:#d9534f; color:#fff; border:none; padding:6px 12px; border-radius:6px; cursor:pointer;">Удалить анкету</button>` : ''}
            <button onclick="window.adminDismissReport('${r.id}')" style="background:#6c757d; color:#fff; border:none; padding:6px 12px; border-radius:6px; cursor:pointer;">Отклонить жалобу</button>
          </div>
        </div>
      `;
    }).join('');
  }

  window.adminDismissReport = async (reportId) => {
    await supabase.from('reports').delete().eq('id', reportId);
    await loadReports();
  };

  window.adminDeleteProfile = async (userId, reportId) => {
    if (!confirm('Точно удалить анкету этого пользователя?')) return;
    await supabase.from('profiles').delete().eq('id', userId);
    await supabase.from('reports').delete().eq('id', reportId);
    await loadReports();
  };
})();
// === ВЫПАДАЮЩИЙ СПИСОК ГОРОДОВ ===
(async function initCitiesList() {
  if (!supabase) return;
  const select = document.getElementById('filter-city');
  if (!select) return;

  const { data } = await supabase.from('profiles').select('city');
  const baseCities = ['Москва', 'Санкт-Петербург', 'Казань', 'Екатеринбург', 'Новосибирск', 'Нижний Новгород', 'Химки'];
  const dbCities = (data || []).map(p => (p.city || '').trim()).filter(Boolean);
  const uniqueCities = [...new Set([...baseCities, ...dbCities])].sort();

  select.innerHTML = '<option value="">Любой город</option>' +
    uniqueCities.map(city => `<option value="${esc(city)}">${esc(city)}</option>`).join('');
})();
// === РАЗДЕЛ ГРУППЫ (СОЗДАНИЕ И ВСТУПЛЕНИЕ) ===
(function initBandsFeature() {
  if (!supabase) return;

  const navBands = document.getElementById('nav-bands');
  const viewBands = document.getElementById('view-bands');
  const bandsListEl = document.getElementById('bands-list');
  const openModalBtn = document.getElementById('open-create-band');
  const modal = document.getElementById('create-band-modal');
  const form = document.getElementById('create-band-form');

  if (!navBands || !viewBands) return;

  // Переключение на вкладку "Группы"
  navBands.addEventListener('click', async (e) => {
    e.preventDefault();
    document.querySelectorAll('.view').forEach(v => {
      v.classList.remove('active');
      v.style.display = 'none';
    });
    document.querySelectorAll('.nav-link').forEach(b => b.classList.remove('active'));
    navBands.classList.add('active');
    viewBands.style.display = 'block';
    viewBands.classList.add('active');
    await loadBands();
  });

  // Возврат на обычные вкладки при клике на другие пункты меню
  document.querySelectorAll('.nav-link[data-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      navBands.classList.remove('active');
      viewBands.style.display = 'none';
    });
  });

  // Открытие окна создания группы
  if (openModalBtn) {
    openModalBtn.addEventListener('click', async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        alert('Чтобы создать группу, сначала войдите в аккаунт.');
        return;
      }
      modal.style.display = 'flex';
    });
  }

  // Сохранение новой группы
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) return;

      const name = document.getElementById('band-name').value.trim();
      const city = document.getElementById('band-city').value.trim();
      const genre = document.getElementById('band-genre').value.trim();
      const looking_for = document.getElementById('band-looking').value.trim();
      const description = document.getElementById('band-desc').value.trim();

      const { data: newBand, error } = await supabase
        .from('bands')
        .insert({ owner_id: session.user.id, name, city, genre, looking_for, description })
        .select()
        .single();

      if (error) {
        alert('Ошибка при создании: ' + error.message);
        return;
      }

      // Автоматически добавляем создателя в участники
      await supabase.from('band_members').insert({
        band_id: newBand.id,
        user_id: session.user.id,
        role: 'Основатель'
      });

      form.reset();
      modal.style.display = 'none';
      await loadBands();
    });
  }

  // Загрузка списка групп и участников
  async function loadBands() {
    bandsListEl.innerHTML = 'Загрузка...';
    const { data: { session } } = await supabase.auth.getSession();
    const currentUserId = session?.user?.id || null;

    const { data: bands, error } = await supabase
      .from('bands')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      bandsListEl.innerHTML = `<p style="color:red;">Ошибка: ${error.message}</p>`;
      return;
    }

    const { data: members } = await supabase.from('band_members').select('*');
    const { data: profiles } = await supabase.from('profiles').select('id, name, instrument');
    const profileMap = {};
    (profiles || []).forEach(p => { profileMap[p.id] = p; });

    if (!bands || bands.length === 0) {
      bandsListEl.innerHTML = '<p>Пока нет ни одной группы. Создайте первую!</p>';
      return;
    }

    bandsListEl.innerHTML = bands.map(b => {
      const bandMembers = (members || []).filter(m => m.band_id === b.id);
      const isMember = currentUserId && bandMembers.some(m => m.user_id === currentUserId);
      const isOwner = currentUserId && b.owner_id === currentUserId;

      const membersHtml = bandMembers.map(m => {
        const prof = profileMap[m.user_id];
        const label = prof ? `${prof.name} (${prof.instrument})` : (m.role || 'Участник');
        return `<span style="display:inline-block; background:#f0efe9; padding:3px 8px; border-radius:6px; font-size:12px; margin:2px 4px 2px 0;">${label}</span>`;
      }).join('');

      let actionBtn = '';
      if (!currentUserId) {
        actionBtn = `<span style="font-size:12px; color:#777;">Войдите, чтобы вступить</span>`;
      } else if (isOwner) {
        actionBtn = `<button onclick="window.deleteBand('${b.id}')" style="background:#d9534f; color:#fff; border:none; padding:7px 12px; border-radius:8px; cursor:pointer; font-size:13px;">Удалить группу</button>`;
      } else if (isMember) {
        actionBtn = `<button onclick="window.leaveBand('${b.id}')" style="background:#6c757d; color:#fff; border:none; padding:7px 12px; border-radius:8px; cursor:pointer; font-size:13px;">Выйти из группы</button>`;
      } else {
        actionBtn = `<button onclick="window.joinBand('${b.id}')" class="button" style="padding:7px 14px; font-size:13px;">Вступить в группу</button>`;
      }

      return `
        <div class="panel" style="padding:18px; border-radius:14px; display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
          <div>
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
              <h3 style="margin:0; font-size:18px;">${b.name}</h3>
              <span style="font-size:12px; background:#e8ece6; padding:3px 8px; border-radius:99px;">${b.city}</span>
            </div>
            <div style="font-size:13px; color:#555; margin-top:6px;">
              <b>Жанр:</b> ${b.genre} · <b>Ищут:</b> ${b.looking_for}
            </div>
            <p style="font-size:14px; margin:10px 0; line-height:1.45;">${b.description || ''}</p>
            <div style="margin-top:8px;">
              <div style="font-size:12px; color:#666; margin-bottom:4px;">Участники (${bandMembers.length}):</div>
              ${membersHtml || '<span style="font-size:12px; color:#888;">Пока никого</span>'}
            </div>
          </div>
          <div style="padding-top:10px; border-top:1px solid #eee; display:flex; justify-content:flex-end;">
            ${actionBtn}
          </div>
        </div>
      `;
    }).join('');
  }

  window.joinBand = async (bandId) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    await supabase.from('band_members').insert({ band_id: bandId, user_id: session.user.id });
    await loadBands();
  };

  window.leaveBand = async (bandId) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    await supabase.from('band_members').delete().eq('band_id', bandId).eq('user_id', session.user.id);
    await loadBands();
  };

  window.deleteBand = async (bandId) => {
    if (!confirm('Удалить эту группу?')) return;
    await supabase.from('bands').delete().eq('id', bandId);
    await loadBands();
  };
})();
// === МУЛЬТИВЫБОР И СВОЙ ВАРИАНТ НАПРАВЛЕНИЯ ===
(function initMultiGenreFilter() {
  const wrap = document.getElementById('genre-multiselect');
  const btn = document.getElementById('genre-dropdown-btn');
  const btnText = document.getElementById('genre-btn-text');
  const menu = document.getElementById('genre-dropdown-menu');
  const hiddenInput = document.getElementById('filter-genre');
  const customInput = document.getElementById('custom-genre-input');
  const boxList = document.getElementById('genre-checkboxes');
  const clearBtn = document.getElementById('clear-genres-btn');
  const closeBtn = document.getElementById('close-genres-btn');

  if (!wrap || !btn || !menu) return;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) menu.style.display = 'none';
  });

  closeBtn?.addEventListener('click', () => { menu.style.display = 'none'; });

  function updateSelectedGenres() {
    const checked = [...boxList.querySelectorAll('input[type="checkbox"]:checked')].map(cb => cb.value);
    const customVal = customInput.value.trim();
    if (customVal && !checked.includes(customVal)) checked.push(customVal);

    hiddenInput.value = checked.join(', ');
    btnText.textContent = checked.length > 0 ? checked.join(', ') : 'Любое направление';
  }

  boxList.addEventListener('change', updateSelectedGenres);
  customInput.addEventListener('input', updateSelectedGenres);

  // Добавление своего варианта в список по нажатию Enter
  customInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = customInput.value.trim();
      if (!val) return;
      const label = document.createElement('label');
      label.style.cssText = 'display:flex; align-items:center; gap:8px; cursor:pointer;';
      label.innerHTML = `<input type="checkbox" value="${val}" checked> ${val}`;
      boxList.prepend(label);
      customInput.value = '';
      updateSelectedGenres();
    }
  });

  clearBtn?.addEventListener('click', () => {
    boxList.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.checked = false);
    customInput.value = '';
    updateSelectedGenres();
  });

  // Фильтрация карточек при нажатии "Найти", если выбрано несколько жанров
  const applyBtn = document.getElementById('apply-filters');
  if (applyBtn) {
    applyBtn.addEventListener('click', () => {
      setTimeout(() => {
        const selected = hiddenInput.value
          .split(',')
          .map(s => s.trim().toLowerCase())
          .filter(Boolean);
        if (selected.length <= 1) return; // Для 1 жанра сработает стандартный фильтр

        document.querySelectorAll('#catalog > *').forEach(card => {
          const text = card.textContent.toLowerCase();
          const match = selected.some(g => text.includes(g));
          card.style.display = match ? '' : 'none';
        });
      }, 250);
    });
  }
})();
// === ЗАГРУЗКА АУДИО В АНКЕТУ И ПЛЕЕР В КАРТОЧКАХ ===
(function initProfileAudioFeature() {
  if (!supabase) return;

  const audioInput = document.getElementById('profile-audio');
  const previewBox = document.getElementById('current-audio-preview');
  const profileForm = document.getElementById('profile-form');
  let latestAudioUrl = null;

  async function loadMySavedAudio() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;

    const { data } = await supabase
      .from('profiles')
      .select('audio_url')
      .eq('id', session.user.id)
      .maybeSingle();

    if (data?.audio_url) {
      latestAudioUrl = data.audio_url;
      if (previewBox) {
        previewBox.innerHTML = `
          <div style="font-size:12px; color:#2b6cb0; margin-bottom:4px;">✓ Текущее аудио в анкете:</div>
          <audio controls src="${latestAudioUrl}" style="width:100%; height:36px;"></audio>
        `;
      }
    }
  }
  loadMySavedAudio();

  if (audioInput) {
    audioInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 10 * 1024 * 1024) {
        alert('Файл слишком большой. Выберите аудио до 10 МБ.');
        audioInput.value = '';
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        alert('Сначала войдите в аккаунт.');
        return;
      }

      if (previewBox) previewBox.innerHTML = '<span style="font-size:13px; color:#666;">Загрузка аудио...</span>';

      const ext = file.name.split('.').pop();
      const filePath = `${session.user.id}/demo_${Date.now()}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('audio')
        .upload(filePath, file, { upsert: true });

      if (uploadError) {
        if (previewBox) previewBox.innerHTML = `<span style="color:red; font-size:13px;">Ошибка загрузки файла: ${uploadError.message}</span>`;
        return;
      }

      const { data: urlData } = supabase.storage.from('audio').getPublicUrl(filePath);
      latestAudioUrl = urlData.publicUrl;

      const { error: dbError } = await supabase
        .from('profiles')
        .update({ audio_url: latestAudioUrl })
        .eq('id', session.user.id);

      if (dbError) {
        if (previewBox) previewBox.innerHTML = `<span style="color:red; font-size:13px;">Ошибка сохранения в базу: ${dbError.message}</span>`;
        return;
      }

      if (previewBox) {
        previewBox.innerHTML = `
          <div style="font-size:12px; color:#2b6cb0; margin-bottom:4px;">✓ Аудио сохранено в анкете:</div>
          <audio controls src="${latestAudioUrl}" style="width:100%; height:36px;"></audio>
        `;
      }

      await renderCatalogAudios();
    });
  }

  // Перезаписываем audio_url после срабатывания основной формы
  if (profileForm) {
    profileForm.addEventListener('submit', () => {
      if (!latestAudioUrl) return;
      [800, 2000].forEach(delay => {
        setTimeout(async () => {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session?.user) return;
          await supabase
            .from('profiles')
            .update({ audio_url: latestAudioUrl })
            .eq('id', session.user.id);
          await renderCatalogAudios();
        }, delay);
      });
    });
  }

  async function renderCatalogAudios() {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, name, audio_url')
      .not('audio_url', 'is', null);

    if (!profiles || profiles.length === 0) return;

    const cards = document.querySelectorAll('.musicians-grid > *, #catalog > *');
    cards.forEach(card => {
      if (card.querySelector('.profile-audio-player')) return;

      const cardText = card.textContent || '';
      const matched = profiles.find(p => p.name && p.audio_url && cardText.includes(p.name));

      if (matched) {
        const playerWrap = document.createElement('div');
        playerWrap.className = 'profile-audio-player';
        playerWrap.style.cssText = 'margin: 10px 0 4px; padding-top: 8px; border-top: 1px solid rgba(0,0,0,0.06);';
        playerWrap.innerHTML = `
          <div style="font-size:11px; color:#666; margin-bottom:4px;">Аудиопример исполнения:</div>
          <audio controls preload="metadata" src="${matched.audio_url}" style="width:100%; height:34px;"></audio>
        `;

        const footer = card.querySelector('.card-footer, .profile-footer') || card.lastElementChild;
        if (footer && footer !== card) {
          card.insertBefore(playerWrap, footer);
        } else {
          card.appendChild(playerWrap);
        }
      }
    });
  }

  setTimeout(renderCatalogAudios, 800);
  setTimeout(renderCatalogAudios, 2200);
  document.getElementById('apply-filters')?.addEventListener('click', () => {
    setTimeout(renderCatalogAudios, 500);
  });
})();
