const firebaseConfig = {
  apiKey: "AIzaSyCzMpS-PnOPEnCL6Fqk8VteNzHMrpXMmS8",
  authDomain: "lab-inventory-b7a6b.firebaseapp.com",
  databaseURL: "https://lab-inventory-b7a6b-default-rtdb.firebaseio.com",
  projectId: "lab-inventory-b7a6b",
  storageBucket: "lab-inventory-b7a6b.firebasestorage.app",
  messagingSenderId: "218879100576",
  appId: "1:218879100576:web:74e6b66f3400cc5c286bc5"
};

// 관리자 이메일만 물품/공간을 추가·수정·삭제할 수 있습니다.
// Keep these identities in sync with Realtime Database rules and the assistant API.
const ADMIN_EMAIL = "envlab1315@gmail.com";
const GUEST_UID = "d305e735-aae2-4fee-a7aa-5eb5a1ec4509";
const CATEGORY_NONE = "해당 없음";

const DEFAULT_LOCATIONS = [
  { id: "greenhouse-storage", label: "온실-창고", group: "온실", major: "온실", middle: "창고", minor: "자재 보관", type: "greenhouse", icon: "warehouse", desc: "상토, 비료, 농자재, 온실 작업 도구 보관" },
  { id: "greenhouse", label: "온실", group: "온실", major: "온실", middle: "재배 공간", minor: "", type: "greenhouse", icon: "sprout", desc: "온실 재배·처리·생육조사 관련 물품" },
  { id: "office", label: "사무실", group: "사무실", major: "사무실", middle: "공용", minor: "", type: "common", icon: "desk", desc: "문서, 노트북, 라벨지, 행정/공용 물품" },
  { id: "lab-storage", label: "실험실-창고", group: "실험실", major: "실험실", middle: "창고", minor: "소모품 보관", type: "lab", icon: "archive", desc: "실험 소모품, 예비 장비, 보관 박스" },
  { id: "lab", label: "실험실", group: "실험실", major: "실험실", middle: "실험 공간", minor: "", type: "lab", icon: "flask", desc: "실험대, 분석, 전처리 관련 물품" },
  { id: "instrument", label: "공동기기실", group: "실험실", major: "실험실", middle: "공동기기실", minor: "분석 장비", type: "lab", icon: "microscope", desc: "공동 장비, 계측기, 분석 장비" },
  { id: "second-floor", label: "2층", group: "건물", major: "건물", middle: "2층", minor: "", type: "common", icon: "stairs", desc: "2층 공간 및 임시 보관 구역" },
  { id: "etc", label: "기타", group: "기타", major: "기타", middle: "미지정", minor: "", type: "common", icon: "more", desc: "아직 세부 위치를 정하지 않은 물품" }
];

const PROJECTS = [
  { id: "field", label: "노지", icon: "field" },
  { id: "greenhouse", label: "온실", icon: "sprout" },
  { id: "both", label: "모두", icon: "layers" },
  { id: "none", label: "없음", icon: "none" }
];

const DEFAULT_CATEGORIES = [CATEGORY_NONE, "HPLC 분석", "흡광도 분석", "장비", "소모품", "시약", "종자", "토양/상토", "비료", "공구", "안전용품", "문서", "기타"];

const state = {
  view: "map",
  search: "",
  locationFilter: "all",
  projectFilter: "all",
  categoryFilter: "all",
  selectedMapMajor: "",
  selectedMapLocation: "greenhouse-storage",
  selectedAdminLocation: "greenhouse-storage",
  theme: localStorage.getItem("labInventoryTheme") || "light"
};

let inventoryRaw = {};
let archiveRaw = {};
let archiveLoaded = false;
let copySource = null;
let settingsRaw = { locations: {}, hiddenLocations: {}, categories: {}, hiddenCategories: {} };
let customCategories = new Set(DEFAULT_CATEGORIES);
let currentUser = null;
let sessionProvider = null;
let memberGrant=null,pendingMember=null,memberCheck=null,memberTimer=null;
let editingItem = null;
let editingLocationId = null;
let tempImageData = null;
let itemPhoto = { pending: false, uploaded: false };
let itemReview = null;
let tempLocationImageData = null;
let dialogResolver = null;
let itemsCache = null;
let searchRenderTimer = null;
let renderFrame = null;
let webpSupported = null;
let inventoryLoaded = false;
let settingsLoaded = false;
let realtimeConnected = null;
let recentItemRef = "";
let recentItemTimer = null;
let recentItemNeedsFocus = false;
const activeOperations = new Set();
const buttonRestoreMap = new WeakMap();
const modalStack = [];
const modalTriggers = new Map();
const modalCloseTimers = new Map();

let app = null;
let db = null;
let auth = null;
let provider = null;
let firebaseReady = false;
let firebaseBooting = false;
let firebaseError = null;
const fb = {};

const els = {
  entry: document.getElementById("entry"),
  entryGoogle: document.getElementById("entryGoogle"),
  entryMember: document.getElementById("entryMember"),
  memberForm: document.getElementById("memberForm"),
  sendCode: document.getElementById("sendCode"),
  checkCode: document.getElementById("checkCode"),
  codeFields: document.getElementById("codeFields"),
  loginCode: document.getElementById("loginCode"),
  entryGuest: document.getElementById("entryGuest"),
  guestForm: document.getElementById("guestForm"),
  guestId: document.getElementById("guestId"),
  guestPassword: document.getElementById("guestPassword"),
  entryRetry: document.getElementById("entryRetry"),
  entryStatus: document.getElementById("entryStatus"),
  atlasApp: document.getElementById("atlasApp"),
  searchInput: document.getElementById("searchInput"),
  themeToggle: document.getElementById("themeToggle"),
  authBtn: document.getElementById("authBtn"),
  authBtnText: document.getElementById("authBtnText"),
  authAvatar: document.getElementById("authAvatar"),
  authMiniTitle: document.getElementById("authMiniTitle"),
  authMiniSub: document.getElementById("authMiniSub"),
  connectionStatus: document.getElementById("connectionStatus"),
  connectionStatusText: document.getElementById("connectionStatusText"),
  pageTitle: document.getElementById("pageTitle"),
  statGrid: document.getElementById("statGrid"),
  dashboardMap: document.getElementById("dashboardMap"),
  attentionList: document.getElementById("attentionList"),
  locationFilterBar: document.getElementById("locationFilterBar"),
  projectFilterBar: document.getElementById("projectFilterBar"),
  categoryFilterBar: document.getElementById("categoryFilterBar"),
  itemGrid: document.getElementById("itemGrid"),
  listMeta: document.getElementById("listMeta"),
  filterSummary: document.getElementById("filterSummary"),
  activeFilterText: document.getElementById("activeFilterText"),
  clearFiltersBtn: document.getElementById("clearFiltersBtn"),
  spaceMap: document.getElementById("spaceMap"),
  mapSpaceTabs: document.getElementById("mapSpaceTabs"),
  mapDetailPanel: document.getElementById("mapDetailPanel"),
  categoryBoard: document.getElementById("categoryBoard"),
  adminStatusPanel: document.getElementById("adminStatusPanel"),
  locationManageList: document.getElementById("locationManageList"),
  itemModal: document.getElementById("itemModal"),
  itemModalTitle: document.getElementById("itemModalTitle"),
  itemNameInput: document.getElementById("itemNameInput"),
  itemAreaSelect: document.getElementById("itemAreaSelect"),
  itemLocationSelect: document.getElementById("itemLocationSelect"),
  zoneTarget: document.getElementById("zoneTarget"),
  itemDetailLocationInput: document.getElementById("itemDetailLocationInput"),
  itemQtyInput: document.getElementById("itemQtyInput"),
  projectSegmented: document.getElementById("projectSegmented"),
  categoryChecklist: document.getElementById("categoryChecklist"),
  customCategoryInput: document.getElementById("customCategoryInput"),
  addCategoryBtn: document.getElementById("addCategoryBtn"),
  itemUsageInput: document.getElementById("itemUsageInput"),
  itemImagePreview: document.getElementById("itemImagePreview"),
  itemImagePlaceholder: document.getElementById("itemImagePlaceholder"),
  itemImageInput: document.getElementById("itemImageInput"),
  itemImageUrlInput: document.getElementById("itemImageUrlInput"),
  imagePickBtn: document.getElementById("imagePickBtn"),
  removeItemImageBtn: document.getElementById("removeItemImageBtn"),
  saveItemBtn: document.getElementById("saveItemBtn"),
  deleteItemBtn: document.getElementById("deleteItemBtn"),
  readOnlyBadge: document.getElementById("readOnlyBadge"),
  locationModal: document.getElementById("locationModal"),
  locationModalTitle: document.getElementById("locationModalTitle"),
  locationNameInput: document.getElementById("locationNameInput"),
  locationGroupInput: document.getElementById("locationGroupInput"),
  locationMiddleInput: document.getElementById("locationMiddleInput"),
  locationSmallInput: document.getElementById("locationSmallInput"),
  locationMajorSuggestions: document.getElementById("locationMajorSuggestions"),
  locationMiddleSuggestions: document.getElementById("locationMiddleSuggestions"),
  locationMinorSuggestions: document.getElementById("locationMinorSuggestions"),
  locationMajorChips: document.getElementById("locationMajorChips"),
  locationMiddleChips: document.getElementById("locationMiddleChips"),
  locationMinorChips: document.getElementById("locationMinorChips"),
  locationTypeSelect: document.getElementById("locationTypeSelect"),
  locationIconSelect: document.getElementById("locationIconSelect"),
  locationDescInput: document.getElementById("locationDescInput"),
  locationImagePreview: document.getElementById("locationImagePreview"),
  locationImagePlaceholder: document.getElementById("locationImagePlaceholder"),
  locationImageInput: document.getElementById("locationImageInput"),
  locationImageUrlInput: document.getElementById("locationImageUrlInput"),
  locationImagePickBtn: document.getElementById("locationImagePickBtn"),
  removeLocationImageBtn: document.getElementById("removeLocationImageBtn"),
  saveLocationBtn: document.getElementById("saveLocationBtn"),
  dialogModal: document.getElementById("dialogModal"),
  dialogTitle: document.getElementById("dialogTitle"),
  dialogMessage: document.getElementById("dialogMessage"),
  dialogCancelBtn: document.getElementById("dialogCancelBtn"),
  dialogOkBtn: document.getElementById("dialogOkBtn"),
  toastRegion: document.getElementById("toastRegion")
};

const SVG = {
  logout: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor'><path d='M10 4H4v16h6m5-13 5 5-5 5M9 12h11'/></svg>",
  dashboard: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M3 13h8V3H3v10Zm10 8h8V3h-8v18ZM3 21h8v-6H3v6Z'/></svg>",
  boxes: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='m3 7 6-4 6 4-6 4-6-4Z'/><path d='m15 7 6 4-6 4-6-4'/><path d='M3 7v7l6 4 6-4V7'/><path d='M15 15v6l6-4v-6'/></svg>",
  map: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z'/><path d='M9 3v15M15 6v15'/></svg>",
  tags: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M20 10 12 2H5v7l8 8a3 3 0 0 0 4 0l3-3a3 3 0 0 0 0-4Z'/><path d='M7.5 6.5h.01'/><path d='m14 14 4 4'/></svg>",
  panel: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M4 5h16v14H4z'/><path d='M9 5v14'/><path d='m15 9-3 3 3 3'/></svg>",
  search: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><circle cx='11' cy='11' r='7'/><path d='m20 20-3.2-3.2'/></svg>",
  google: "<svg viewBox='0 0 24 24' fill='currentColor'><path d='M21.6 12.23c0-.74-.07-1.45-.19-2.13H12v4.03h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.43Z'/><path d='M12 22c2.7 0 4.96-.89 6.62-2.42l-3.24-2.51c-.9.6-2.04.95-3.38.95-2.6 0-4.81-1.76-5.6-4.12H3.06v2.6A10 10 0 0 0 12 22Z'/><path d='M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.06a10 10 0 0 0 0 9l3.34-2.6Z'/><path d='M12 5.98c1.47 0 2.78.5 3.81 1.49l2.87-2.87C16.96 2.99 14.7 2 12 2A10 10 0 0 0 3.06 7.5l3.34 2.6C7.19 7.74 9.4 5.98 12 5.98Z'/></svg>",
  plus: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4'><path d='M12 5v14M5 12h14'/></svg>",
  sun: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><circle cx='12' cy='12' r='4'/><path d='M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41'/></svg>",
  moon: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z'/></svg>",
  trash: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M3 6h18'/><path d='M8 6V4h8v2'/><path d='M6 6l1 18h10l1-18'/><path d='M10 11v6M14 11v6'/></svg>",
  warehouse: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M3 10 12 4l9 6'/><path d='M5 10v10h14V10'/><path d='M9 20v-6h6v6'/><path d='M9 10h6'/></svg>",
  sprout: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M12 20V10'/><path d='M12 10C8 10 5 7 5 3c4 0 7 3 7 7Z'/><path d='M12 12c4 0 7-3 7-7-4 0-7 3-7 7Z'/></svg>",
  desk: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M4 8h16v5H4z'/><path d='M6 13v7M18 13v7M10 13v7M14 13v7'/><path d='M8 4h8v4H8z'/></svg>",
  archive: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M4 7h16v14H4z'/><path d='M3 3h18v4H3z'/><path d='M10 12h4'/></svg>",
  flask: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M9 2h6'/><path d='M10 2v6l-5 9a4 4 0 0 0 3.5 6h7a4 4 0 0 0 3.5-6l-5-9V2'/><path d='M7 16h10'/></svg>",
  microscope: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M9 3h4l-2 7H7l2-7Z'/><path d='m11 10 3 3'/><path d='M16 13a5 5 0 0 1-5 5H6'/><path d='M6 21h12'/><path d='M18 21v-3'/></svg>",
  building: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M4 21V5a2 2 0 0 1 2-2h8v18'/><path d='M14 8h6v13'/><path d='M8 7h2M8 11h2M8 15h2M17 12h1M17 16h1'/></svg>",
  stairs: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M4 19h5v-4h5v-4h6V5'/></svg>",
  more: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><circle cx='5' cy='12' r='1'/><circle cx='12' cy='12' r='1'/><circle cx='19' cy='12' r='1'/></svg>",
  field: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M3 17c4-4 8-4 12 0 2 2 4 2 6 0'/><path d='M3 12c4-4 8-4 12 0 2 2 4 2 6 0'/><path d='M3 7c4-4 8-4 12 0 2 2 4 2 6 0'/></svg>",
  layers: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='m12 2 9 5-9 5-9-5 9-5Z'/><path d='m3 12 9 5 9-5'/><path d='m3 17 9 5 9-5'/></svg>",
  none: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><circle cx='12' cy='12' r='8'/><path d='M8 12h8'/></svg>",
  image: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M4 5h16v14H4z'/><path d='m4 15 4-4 4 4 3-3 5 5'/><circle cx='9' cy='9' r='1.5'/></svg>",
  upload: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M12 16V4'/><path d='m7 9 5-5 5 5'/><path d='M4 20h16'/></svg>",
  x: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4'><path d='M18 6 6 18M6 6l12 12'/></svg>",
  box: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='m3 7 9-4 9 4-9 4-9-4Z'/><path d='M3 7v10l9 4 9-4V7'/><path d='M12 11v10'/></svg>",
  alert: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M12 9v4'/><path d='M12 17h.01'/><path d='M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z'/></svg>",
  shield: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z'/><path d='m9 12 2 2 4-5'/></svg>",
  lock: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M6 10V8a6 6 0 0 1 12 0v2'/><path d='M5 10h14v11H5z'/></svg>",
  user: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><circle cx='12' cy='8' r='4'/><path d='M4 22a8 8 0 0 1 16 0'/></svg>",
  check: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2.4'><path d='m4 12 5 5L20 6'/></svg>",
  location: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M12 21s7-4.4 7-11a7 7 0 0 0-14 0c0 6.6 7 11 7 11Z'/><circle cx='12' cy='10' r='2'/></svg>",
  edit: "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2'><path d='M12 20h9'/><path d='M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z'/></svg>"
};

function init() {
  applyTheme();
  hydrateIcons(els.entry);
  const roles=document.getElementById("entryRoles");
  roles.addEventListener("click",event=>{
    const role=event.target.closest("[data-role]")?.dataset.role;
    if(!role||activeOperations.has("auth"))return;
    for(const b of roles.querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.role===role));
    els.entryGoogle.hidden=role!=="admin";
    els.memberForm.hidden=role!=="member";
    els.guestForm.hidden=document.getElementById("guestHelp").hidden=role!=="guest";
    els.guestPassword.value="";
    if(firebaseReady)els.entryStatus.textContent="";
  });
  els.memberForm.addEventListener("submit",event=>{
    event.preventDefault();
    if(document.activeElement===els.loginCode)return submitEmail(true);
    if(document.activeElement===document.getElementById("memberEmail"))return submitEmail(false);
    const info=readMemberFields();
    delete info.email;
    if(!info.family||!info.given)return entryStatus("성과 이름을 모두 입력해 주세요.");
    enterAtlas(false,info);
  });
  els.sendCode.addEventListener("click",()=>submitEmail(false));
  els.checkCode.addEventListener("click",()=>submitEmail(true));
  els.entryGoogle.addEventListener("click", () => enterAtlas(false));
  els.guestForm.addEventListener("submit", event => {
    event.preventDefault();
    enterAtlas(true);
  });
  els.entryRetry.addEventListener("click", initFirebase);
  initFirebase();
}

function entryStatus(message = "", busy = false, retry = false) {
  els.entryStatus.textContent = message;
  els.entryMember.disabled = els.entryGoogle.disabled = els.entryGuest.disabled = busy || retry;
  els.sendCode.disabled=els.checkCode.disabled=busy||retry;
  for(const field of els.memberForm.querySelectorAll("input"))field.disabled=busy||retry;
  els.guestId.disabled = els.guestPassword.disabled = busy || retry;
  els.entryRetry.hidden = !retry;
}

function openWorkspace() {
  els.entry.hidden = true;
  els.atlasApp.hidden = false;
  setView("map");
  bindEvents();
  spaces.init();
  inventoryAssistant.init();
  renderAll();
  window.LabInventoryFullAppReady = true;
  updateAuthUI();
  watchConnection();
  watchInventory();
  watchSettings();
  if (canEdit()) watchArchive();
  document.getElementById("mainContent").focus({preventScroll:true});
}

function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((node) => {
    const key = node.dataset.icon;
    node.innerHTML = icon(key);
  });
}

function bindEvents() {
  document.getElementById("adminMapBar").addEventListener("click",event=>{
    const id=event.target.closest("button")?.dataset.panel;
    if(!id||!canEdit()||state.view!=="admin")return;
    const panel=document.getElementById(id);
    if(id==="archivePanel")panel.open=true;
    panel.tabIndex=-1;
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:"start"});
  });
  document.getElementById("adminMapTop").addEventListener("click",()=>{
    window.scrollTo(0,0);
    document.getElementById("mainContent").focus({preventScroll:true});
  });
  document.getElementById("showFilters").addEventListener("click", (event) => {
    const panel = document.getElementById("filters");
    panel.hidden = !panel.hidden;
    event.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
  });
  els.themeToggle.addEventListener("click", toggleTheme);
  els.searchInput.addEventListener("input", (event) => {
    state.search = searchKey(event.target.value);
    if (state.search && state.view !== "items") setView("items", { animate: false });
    scheduleItemSearchRender();
  });
  els.authBtn.addEventListener("click", handleAuthClick);
  document.getElementById("locateItem").addEventListener("click", () => {
    if (!editingItem) return;
    const {location, loc, refKey} = editingItem;
    closeModal("itemModal");
    if(state.view!=="admin")setView("map");
    else window.scrollTo(0,0);
    spaces.openLocation(location, loc, refKey);
  });
  els.clearFiltersBtn?.addEventListener("click", resetSearchAndFilters);
  document.getElementById("addItemBtn").addEventListener("click", () => openItemModal());
  document.querySelectorAll("[data-open-add]").forEach((btn) => btn.addEventListener("click", () => openItemModal()));
  els.imagePickBtn.addEventListener("click", () => els.itemImageInput.click());
  els.removeItemImageBtn.addEventListener("click", clearItemImage);
  els.itemImageInput.addEventListener("change", handleImageSelect);
  els.itemImageUrlInput.addEventListener("change", handleItemImageUrlChange);
  els.itemImageUrlInput.addEventListener("blur", handleItemImageUrlChange);
  els.locationImagePickBtn.addEventListener("click", () => els.locationImageInput.click());
  els.removeLocationImageBtn.addEventListener("click", clearLocationImage);
  els.locationImageInput.addEventListener("change", handleLocationImageSelect);
  els.locationImageUrlInput.addEventListener("change", handleLocationImageUrlChange);
  els.locationImageUrlInput.addEventListener("blur", handleLocationImageUrlChange);
  els.addCategoryBtn.addEventListener("click", addCategoryFromInput);
  els.projectSegmented.addEventListener("click", handleProjectSegmentClick);
  els.projectSegmented.addEventListener("change", syncItemModalSelectors);
  els.categoryChecklist.addEventListener("click", handleCategoryCheckClick);
  els.categoryChecklist.addEventListener("change", handleCategoryToggle);
  els.saveLocationBtn.addEventListener("click", saveLocation);
  [els.locationGroupInput, els.locationMiddleInput, els.locationSmallInput].forEach((input) => {
    input?.addEventListener("input", updateLocationHierarchyOptions);
    input?.addEventListener("focus", updateLocationHierarchyOptions);
  });
  els.customCategoryInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addCategoryFromInput();
    }
  });
  els.saveItemBtn.addEventListener("click", saveItem);
  document.getElementById("existingItem").addEventListener("change",e=>useExistingItem(e.target.value));
  els.itemAreaSelect.addEventListener("change",()=>renderItemPlaces());
  els.itemLocationSelect.addEventListener("change",()=>renderItemZones());
  els.zoneTarget.addEventListener("change",updatePositionNote);
  els.itemDetailLocationInput.addEventListener("input",updatePositionNote);
  document.getElementById("moveItemBtn").addEventListener("click",()=>{
    if(!editingItem||!canChangeItems())return;
    els.itemAreaSelect.focus();
    els.saveItemBtn.textContent="이동 저장";
    document.getElementById("itemModalDescription").textContent="이동할 구역 또는 보관 장소를 선택한 후 저장해 주세요. 현재 위치: "+editingItem.address;
  });
  els.deleteItemBtn.addEventListener("click", deleteItem);
  els.dialogOkBtn.addEventListener("click", () => closeDialog(true));
  els.dialogCancelBtn.addEventListener("click", () => closeDialog(false));

  document.addEventListener("click", (event) => {
    const closeBtn = event.target.closest("[data-close-modal]");
    if (closeBtn) closeModal(closeBtn.dataset.closeModal);

    const modalOverlay = event.target.classList.contains("modal-overlay") ? event.target : null;
    if (modalOverlay && modalOverlay.id !== "dialogModal" && topModal()?.id === modalOverlay.id) closeModal(modalOverlay.id);

    const viewBtn = event.target.closest("[data-view]");
    if (viewBtn) setView(viewBtn.dataset.view, { animate: event.detail > 0 });

    const locBtn = event.target.closest("[data-location-filter]");
    if (locBtn) {
      if (state.view !== "items") clearFilterValues();
      state.locationFilter = locBtn.dataset.locationFilter;
      setView("items");
      renderFilters();
      renderItems();
      hydrateIcons(els.locationFilterBar);
    }

    const projectBtn = event.target.closest("[data-project-filter]");
    if (projectBtn) {
      state.projectFilter = projectBtn.dataset.projectFilter;
      setView("items");
      renderFilters();
      renderItems();
      hydrateIcons(els.projectFilterBar);
    }

    const categoryBtn = event.target.closest("[data-category-filter]");
    if (categoryBtn) {
      if (state.view !== "items") clearFilterValues();
      state.categoryFilter = categoryBtn.dataset.categoryFilter;
      setView("items");
      renderFilters();
      renderItems();
      hydrateIcons(els.categoryFilterBar);
    }

    const place = event.target.closest("[data-place-match]");
    if(place){
      if(state.view!=="admin")setView("map");
      window.scrollTo(0,0);
      spaces.openLocation(getLocation(place.dataset.placeMatch),place.dataset.address);
    }
    const itemCard = event.target.closest("[data-item-ref]");
    if (itemCard) {
      const item = findItemByRef(itemCard.dataset.itemRef);
      if (item && (spaces.retired(item.location) || itemCard.matches(".location-item-row, [data-item-detail]"))) openItemModal(item);
      else if (item) {
        if(state.view!=="admin")setView("map");
        window.scrollTo(0, 0);
        spaces.openLocation(item.location, item.loc, item.refKey);
      }
    }

    const mapLocation = event.target.closest("[data-map-location]");
    if (mapLocation) {
      if(state.view!=="admin")setView("map");
      else window.scrollTo(0,0);
      spaces.openLocation(getLocation(mapLocation.dataset.mapLocation));
    }
    const adminLocationTab = event.target.closest("[data-admin-location-tab]");
    if (adminLocationTab) {
      state.selectedAdminLocation = adminLocationTab.dataset.adminLocationTab;
      renderAdminPanel();
    }

    const openLocationBtn = event.target.closest("[data-open-location-modal]");
    if (openLocationBtn) openLocationModal();

    const editLocationBtn = event.target.closest("[data-edit-location]");
    if (editLocationBtn) openLocationModal(getLocation(editLocationBtn.dataset.editLocation));

    const deleteLocationBtn = event.target.closest("[data-delete-location]");
    if (deleteLocationBtn) deleteLocation(deleteLocationBtn.dataset.deleteLocation, deleteLocationBtn);

    const saveCategoryBtn = event.target.closest("[data-save-category]");
    if (saveCategoryBtn) saveCategoryFromBoard(saveCategoryBtn);

    const deleteCategoryBtn = event.target.closest("[data-delete-category]");
    if (deleteCategoryBtn) deleteCategory(deleteCategoryBtn.dataset.deleteCategory, deleteCategoryBtn);

    const restoreCategoryBtn = event.target.closest("[data-restore-category]");
    if (restoreCategoryBtn) restoreCategory(restoreCategoryBtn.dataset.restoreCategory, restoreCategoryBtn);

    const restoreLocationBtn = event.target.closest("[data-restore-location]");
    if (restoreLocationBtn) restoreLocation(restoreLocationBtn.dataset.restoreLocation, restoreLocationBtn);
    const restoreStock=event.target.closest("[data-restore-item]");
    if(restoreStock)restoreItem(restoreStock.dataset.restoreItem,restoreStock);
    const restoreLayout=event.target.closest("[data-restore-layout]");
    if(restoreLayout)spaces.restoreLayout(restoreLayout.dataset.restoreLayout,restoreLayout);

    const hierarchyBtn = event.target.closest("[data-location-hierarchy-field]");
    if (hierarchyBtn) {
      applyLocationHierarchySuggestion(hierarchyBtn.dataset.locationHierarchyField, hierarchyBtn.dataset.locationHierarchyValue || "");
    }

    const qtyBtn = event.target.closest("[data-qty-delta]");
    if (qtyBtn) {
      const delta = Number(qtyBtn.dataset.qtyDelta) || 0;
      changeQty(delta);
    }
  });

  document.addEventListener("error", handleDynamicImageError, true);

  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !topModal() && !event.target.closest("input, textarea, select, [contenteditable]")) {
      event.preventDefault();
      els.searchInput.focus();
    }
    if (event.key === "Enter" && event.target?.id === "categoryAdminInput") {
      event.preventDefault();
      saveCategoryFromBoard();
      return;
    }
    if (event.key === "Escape" && topModal()) {
      event.preventDefault();
      if (topModal() === els.dialogModal) closeDialog(false);
      else closeModal(topModal().id);
    }
    if (event.key === "Tab" && topModal()) trapModalFocus(event, topModal());
    if (event.key === "Enter" && topModal() === els.dialogModal && !event.target.closest("textarea")) {
      event.preventDefault();
      closeDialog(true);
    }
  });
}

function applyTheme() {
  const theme = state.theme === "light" ? "light" : "dark";
  const nextThemeIcon = theme === "light" ? "moon" : "sun";
  const nextThemeTitle = theme === "light" ? "다크 모드로 전환" : "라이트 모드로 전환";

  state.theme = theme;
  document.body.classList.toggle("theme-light", theme === "light");
  document.body.classList.toggle("theme-dark", theme !== "light");
  document.documentElement.style.colorScheme = theme;

  const iconSlot = els.themeToggle.querySelector("[data-icon]");
  iconSlot.dataset.icon = nextThemeIcon;
  iconSlot.innerHTML = icon(nextThemeIcon);
  els.themeToggle.title = nextThemeTitle;
  els.themeToggle.setAttribute("aria-label", nextThemeTitle);
  document.querySelector('meta[name="theme-color"]').content = theme === "light" ? "#ffffff" : "#162622";
}

function toggleTheme() {
  state.theme = state.theme === "light" ? "dark" : "light";
  localStorage.setItem("labInventoryTheme", state.theme);
  applyTheme();
}

async function initFirebase() {
  if (firebaseReady || firebaseBooting) return;
  firebaseBooting = true;
  firebaseError = null;
  entryStatus("로그인 상태를 확인하고 있습니다…", true);
  try {
    const [appModule, databaseModule, authModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js"),
      import("https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js")
    ]);

    fb.ref = databaseModule.ref;
    fb.onValue = databaseModule.onValue;
    fb.set = databaseModule.set;
    fb.remove = databaseModule.remove;
    fb.update = databaseModule.update;
    fb.signInWithPopup = authModule.signInWithPopup;
    fb.signInWithCustomToken = authModule.signInWithCustomToken;
    fb.signInWithEmailAndPassword = authModule.signInWithEmailAndPassword;
    fb.setPersistence = authModule.setPersistence;
    fb.browserSessionPersistence = authModule.browserSessionPersistence;
    fb.signOut = authModule.signOut;
    fb.onAuthStateChanged = authModule.onAuthStateChanged;

    app = appModule.initializeApp(firebaseConfig);
    db = databaseModule.getDatabase(app);
    auth = authModule.getAuth(app);
    provider = new authModule.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account", login_hint: ADMIN_EMAIL });

    firebaseReady = true;
    firebaseError = null;
    watchAuth();
  } catch (error) {
    firebaseError = error;
    firebaseReady = false;
    entryStatus("로그인 서비스에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.", false, true);
  } finally {
    firebaseBooting = false;
  }
}

function canUseFirebase() {
  return firebaseReady && db && auth && provider && fb.ref && fb.set && fb.remove && fb.update;
}

function explainFirebaseError() {
  if (location.protocol === "file:") {
    return "현재 file:// 방식으로 열린 것 같습니다. 화면 전환과 테마 변경은 가능하지만 Google 로그인/저장은 로컬 서버에서 테스트해야 안정적으로 동작합니다. 터미널에서 python3 -m http.server 5500 실행 후 http://localhost:5500 으로 접속해주세요.";
  }
  return friendlyFirebaseError(firebaseError, "Firebase SDK를 불러오지 못했습니다. 인터넷 연결과 Firebase 설정을 확인해주세요.");
}

function dbRef(path) {
  if (!canUseFirebase()) throw new Error(explainFirebaseError());
  return fb.ref(db, path);
}

function dbSet(path, value) {
  return fb.set(dbRef(path), value);
}

function dbRemove(path) {
  return fb.remove(dbRef(path));
}

function dbUpdate(updates) {
  return fb.update(dbRef("/"), updates);
}

function watchConnection() {
  fb.onValue(fb.ref(db, ".info/connected"), (snapshot) => {
    realtimeConnected = snapshot.val() === true;
    updateConnectionUI();
  });
}

function isVerifiedGoogleUser(user) {
  return user?.email === ADMIN_EMAIL && verifiedGoogle(user);
}

function verifiedGoogle(user) {
  return !!user?.email && !user.isAnonymous && user.emailVerified === true &&
    user.providerData?.some(provider => provider.providerId === "google.com") === true;
}

const memberMessages={
  linked:"이미 다른 Google 계정과 연결된 이름입니다. 등록한 계정으로 로그인하거나 관리자에게 문의해 주세요.",
  mismatch:"GEH Lab 현재 구성원 명단과 일치하지 않습니다. 입력한 이름과 로그인 계정을 확인해 주세요.",
  renew:"인증 기간이 끝났습니다. 일반 로그인에서 정보를 다시 입력해 주세요.",
  changed:"다른 곳에서 변경된 물품입니다. 창을 닫고 최신 내용을 확인해 주세요.",
  location:"현재 사용할 수 없는 보관 장소입니다. 위치를 다시 선택해 주세요.",
  invalid:"물품명, 수량과 사진을 확인해 주세요.",
  unavailable:"지금은 GEH Lab 구성원 정보를 확인할 수 없습니다. 잠시 후 다시 시도해 주세요."
};
async function memberRequest(user,body){
  const token=await user.getIdToken();
  const response=await fetch("/api/member",{method:"POST",cache:"no-store",redirect:"error",
    headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(18000)});
  const result=await response.json();
  if(!response.ok)throw Object.assign(new Error("member"),{reason:result.error,status:response.status});
  return result;
}
async function memberAccess(user,entry){
  const result=await memberRequest(user,{action:"access",entry:entry||undefined});
  if(!result.name||!Number.isFinite(result.until)||!Number.isFinite(result.expires)||result.until<=Date.now())throw Error("invalid grant");
  return {...result,uid:user.uid};
}
function canChangeItems(){
  return canEdit()||!!(memberGrant&&["custom","google.com"].includes(sessionProvider)&&memberGrant.uid===currentUser?.uid&&
    Math.min(memberGrant.until,memberGrant.expires)>Date.now());
}

function scheduleMemberCheck(){
  clearTimeout(memberTimer);
  if(memberGrant)memberTimer=setTimeout(recheckMember,Math.max(0,memberGrant.until-Date.now()+50));
}
async function lockMember(){
  memberGrant=null;
  clearTimeout(memberTimer);
  els.atlasApp.hidden=true;
  els.entry.hidden=false;
  entryStatus("일반 구성원 인증이 만료되었거나 명단을 확인할 수 없습니다. 다시 로그인해 주세요.",true);
  try{await fb.signOut(auth)}catch{location.reload()}
}
async function recheckMember(){
  if(!memberGrant||!currentUser)return false;
  if(canChangeItems())return true;
  if(memberCheck)return memberCheck;
  const user=currentUser;
  els.atlasApp.inert=true;
  memberCheck=(async()=>{
    try{
      const grant=await memberAccess(user);
      if(currentUser!==user)return false;
      memberGrant=grant;
      scheduleMemberCheck();
      return true;
    }catch{
      if(currentUser===user)await lockMember();
      return false;
    }finally{
      els.atlasApp.inert=false;
      memberCheck=null;
    }
  })();
  return memberCheck;
}

function watchAuth() {
  let generation = 0;
  let refusal = "";
  fb.onAuthStateChanged(auth, async (user) => {
    const attempt = ++generation;
    if (currentUser && currentUser !== user) {
      // Drop all listeners, form drafts, search results and the 3D iframe on session change.
      currentUser = null;
      sessionProvider = null;
      memberGrant=pendingMember=null;
      clearTimeout(memberTimer);
      els.atlasApp.hidden = true;
      els.entry.hidden = false;
      entryStatus("로그인 화면으로 돌아갑니다…", true);
      location.reload();
      return;
    }
    if (!user) {
      els.atlasApp.hidden = true;
      els.entry.hidden = false;
      entryStatus(refusal);
      refusal = "";
      return;
    }
    if (currentUser) return;
    entryStatus("로그인 권한을 확인하고 있습니다…", true);
    let method;
    try {
      if (user.uid && !user.isAnonymous) method = (await user.getIdTokenResult()).signInProvider;
    } catch {
      refusal = "로그인 정보를 확인하지 못했습니다. 다시 로그인해 주세요.";
    }
    if (attempt !== generation) return;
    // A linked Google provider alone does not identify the current sign-in method.
    let grant=null;
    const info=pendingMember;
    pendingMember=null;
    const admin = method === "google.com" && !info && isVerifiedGoogleUser(user);
    const guest = method === "password" && user.uid === GUEST_UID;
    if((method==="custom"||method==="google.com"&&!isVerifiedGoogleUser(user)&&verifiedGoogle(user))&&typeof user.getIdToken==="function"){
      entryStatus("GEH Lab 현재 구성원 명단을 확인하고 있습니다…",true);
      try{grant=await memberAccess(user,info)}
      catch(error){refusal=memberMessages[error.reason]||memberMessages.unavailable}
      if(attempt!==generation)return;
    }
    if (!admin && !guest && !grant) {
      refusal ||= method === "google.com"
        ? "로그인 유형과 Google 계정을 확인해 주세요."
        : "허용되지 않은 계정입니다. 다시 로그인해 주세요.";
      try {
        await fb.signOut(auth);
      } catch {
        if (attempt === generation) entryStatus("로그인 정보를 초기화하지 못했습니다. 페이지를 새로고침해 주세요.");
      }
      return;
    }
    sessionProvider = method;
    memberGrant=grant;
    currentUser = user;
    els.guestPassword.value = "";
    openWorkspace();
    if(grant){
      if(codeTimer)clearInterval(codeTimer);
      els.memberForm.reset?.();
      scheduleMemberCheck();
      window.addEventListener("focus",recheckMember);
      document.addEventListener("visibilitychange",()=>{if(!document.hidden)recheckMember()});
      showToast(grant.name+"님, 환영합니다. GEH Lab 구성원 정보가 일치합니다.","success");
    }
  });
}

function watchInventory() {
  const inventoryRef = fb.ref(db, "inventory");
  fb.onValue(inventoryRef, (snapshot) => {
    inventoryRaw = snapshot.val() || {};
    inventoryLoaded = true;
    invalidateCaches();
    rebuildCategorySet();
    renderAll();
    updateConnectionUI();
  }, (error) => {
    inventoryLoaded = false;
    firebaseError = error;
    updateConnectionUI();
    showDialog("데이터 읽기 오류", friendlyFirebaseError(error, "물품 데이터를 불러오지 못했습니다."), { alertOnly: true });
  });
}

function watchSettings() {
  const settingsRef = fb.ref(db, "settings");
  fb.onValue(settingsRef, (snapshot) => {
    const value = snapshot.val() || {};
    settingsRaw = {
      aliases: value.aliases || {},
      layouts: value.layouts || {},
      locations: value.locations || {},
      hiddenLocations: value.hiddenLocations || {},
      categories: value.categories || {},
      hiddenCategories: value.hiddenCategories || {}
    };
    settingsLoaded = true;
    invalidateCaches();
    spaces.syncSettings();
    rebuildCategorySet();
    renderAll();
    updateConnectionUI();
  }, (error) => {
    settingsLoaded = false;
    firebaseError = error;
    updateConnectionUI();
    showDialog("설정 읽기 오류", friendlyFirebaseError(error, "공간 설정을 불러오지 못했습니다."), { alertOnly: true });
  });
}

let codeTimer;
function readMemberFields(){
  const data=new FormData(els.memberForm);
  return Object.fromEntries(["family","given","email"].map(k=>[k,data.get(k)?.trim()||""]));
}
async function submitEmail(check){
  if(!firebaseReady||currentUser||activeOperations.has("auth"))return;
  if(location.protocol!=="https:"&&!["localhost","127.0.0.1","[::1]"].includes(location.hostname))return entryStatus("보안 연결이 필요합니다.");
  const entry=readMemberFields();
  if(!entry.family||!entry.given||!entry.email||!document.getElementById("memberEmail").checkValidity())
    return entryStatus("성과 이름, GEH Lab에 등록된 이메일을 입력해 주세요.");
  const code=els.loginCode.value.trim();
  if(check&&!/^\d{6}$/.test(code))return entryStatus("인증번호 6자리를 입력해 주세요.");
  activeOperations.add("auth");
  const started=Date.now();
  entryStatus(check?"인증번호를 확인하고 있습니다…":"인증번호를 보내고 있습니다…",true);
  try{
    const response=await fetch("/api/member?mode=email",{method:"POST",redirect:"error",cache:"no-store",
      headers:{"Content-Type":"application/json"},body:JSON.stringify(check?{...entry,code}:entry),
      signal:AbortSignal.timeout(22000)});
    const result=await response.json();
    if(!response.ok){
      if(result.error==="code")return entryStatus("인증번호가 틀리거나 만료되었습니다. 다시 확인해 주세요.");
      throw Error("mail");
    }
    if(check){
      pendingMember=entry;
      await fb.signInWithCustomToken(auth,result.token);
      return;
    }
    els.codeFields.hidden=false;
    els.loginCode.value="";
    entryStatus("명단과 일치하면 메일이 발송됩니다. 2분 안에 입력하세요. 재발송은 1분 뒤 가능합니다.");
    const end=started+result.seconds*1000;
    if(codeTimer)clearInterval(codeTimer);
    const tick=()=>{
      const left=Math.max(0,Math.ceil((end-Date.now())/1000));
      document.getElementById("codeTimer").textContent=left?Math.floor(left/60)+":"+String(left%60).padStart(2,"0"):"만료 · 다시 받아 주세요";
      els.sendCode.disabled=left>60||activeOperations.has("auth");
      if(!left)clearInterval(codeTimer);
    };
    codeTimer=setInterval(tick,1000);
    tick();
    els.loginCode.focus();
  }catch{
    pendingMember=null;
    entryStatus("이메일 인증을 사용할 수 없습니다. Google 로그인으로 다시 시도해 주세요.");
  }finally{activeOperations.delete("auth")}
}

async function enterAtlas(guest,info=null) {
  if (!firebaseReady || currentUser || activeOperations.has("auth")) return;
  if (location.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
    entryStatus("보안 연결(HTTPS)로 접속한 뒤 로그인해 주세요.");
    return;
  }
  const id = els.guestId.value.trim();
  const password = guest ? els.guestPassword.value : "";
  els.guestPassword.value = "";
  if (guest && (!/^[a-zA-Z0-9_-]{1,64}$/.test(id) || !password.trim() || password.length > 4096)) {
    entryStatus("게스트 아이디와 비밀번호를 입력해 주세요.");
    (!id ? els.guestId : els.guestPassword).focus();
    return;
  }
  activeOperations.add("auth");
  pendingMember=info;
  entryStatus(guest ? "게스트로 로그인하고 있습니다…" : "Google 창에서 계정을 선택해 주세요.", true);
  try {
    if (guest) {
      await fb.setPersistence(auth, fb.browserSessionPersistence);
      await fb.signInWithEmailAndPassword(auth, id + "@geh-atlas.vercel.app", password);
    } else {
      provider.setCustomParameters?.(info?{prompt:"select_account"}:{prompt:"select_account",login_hint:ADMIN_EMAIL});
      await fb.signInWithPopup(auth, provider);
    }
    // Only the Firebase auth observer can open the workspace.
  } catch (error) {
    pendingMember=null;
    const disabled = ["auth/operation-not-allowed", "auth/admin-restricted-operation"].includes(error?.code);
    const message = disabled
      ? (guest ? "게스트 로그인을 사용하려면 Firebase에서 이메일/비밀번호 로그인을 켜 주세요." : "Firebase에서 Google 로그인을 켜 주세요.")
      : friendlyFirebaseError(error, "로그인에 실패했습니다. 다시 시도해 주세요.");
    entryStatus(error?.code === "auth/popup-closed-by-user" ? "Google 로그인을 취소했습니다." : message);
    (guest ? els.guestPassword : info ? els.entryMember : els.entryGoogle).focus();
  } finally {
    activeOperations.delete("auth");
  }
}

async function handleAuthClick() {
  if (!currentUser || activeOperations.has("auth")) return;
  const question = sessionProvider === "password" ? "게스트 이용을 종료하고 로그인 화면으로 돌아갈까요?" : "현재 계정에서 로그아웃하시겠습니까?";
  if (!await showDialog("로그아웃", question)) return;
  activeOperations.add("auth");
  els.authBtn.disabled = true;
  try {
    await fb.signOut(auth);
  } catch (error) {
    showDialog("로그아웃 실패", friendlyFirebaseError(error, "로그아웃하지 못했습니다."), {alertOnly:true});
  } finally {
    activeOperations.delete("auth");
    els.authBtn.disabled = false;
  }
}

function isAdminUser(user = currentUser) {
  return sessionProvider === "google.com" && isVerifiedGoogleUser(user);
}

function canEdit() {
  return isAdminUser();
}

function updateAuthUI() {
  const editable = canEdit();
  document.body.classList.toggle("editor-mode", editable);
  document.body.classList.toggle("admin-mode", editable);
  document.body.classList.toggle("member-mode", !!memberGrant);
  if (els.itemModal?.classList.contains("open") || els.locationModal?.classList.contains("open")) {
    updateFormAccess();
  }
  const guest = sessionProvider === "password";
  document.body.classList.toggle("guest-mode", !!guest);
  if (guest) {
    els.authBtnText.textContent = "게스트 종료";
    els.authMiniTitle.textContent = "게스트";
    els.authMiniSub.textContent = "읽기 전용";
    els.authAvatar.textContent = "G";
  } else if (currentUser) {
    els.authBtnText.textContent = "로그아웃";
    els.authMiniTitle.textContent = memberGrant?.name || currentUser.displayName || currentUser.email || "Google 사용자";
    els.authMiniSub.textContent = editable ? "관리자 · 편집 가능" : memberGrant?"일반 구성원 · 물품 편집":"읽기 전용";
    if (currentUser.photoURL) {
      els.authAvatar.innerHTML = `<img src="${escapeAttr(currentUser.photoURL)}" alt="Google profile" />`;
    } else {
      els.authAvatar.textContent = initials(memberGrant?.name || currentUser.displayName || currentUser.email || "G");
    }
  } else {
    els.authBtnText.textContent = firebaseError && !firebaseReady ? "연결 확인" : "Google 로그인";
    els.authMiniTitle.textContent = firebaseError && !firebaseReady ? "Firebase 연결 실패" : "로그인 필요";
    els.authMiniSub.textContent = firebaseError && !firebaseReady ? "설정/로컬 서버 확인" : "관리자 계정으로 편집";
    els.authAvatar.textContent = firebaseError && !firebaseReady ? "!" : "G";
  }
  els.authBtn.setAttribute("aria-label", guest ? "게스트 종료" : `${editable ? "관리자" : "일반 구성원"} 계정 로그아웃`);
}

function setView(view, options = {}) {
  if (view === "admin" && !canEdit()) return;
  if (!view || !document.querySelector(`[data-view-section="${view}"]`)) return;
  const changed = state.view !== view;
  state.view = view;
  document.body.className = document.body.className.replace(/\bview-\w+\b/g, "").trim();
  document.body.classList.add(`view-${view}`);
  document.querySelectorAll(".sections [data-view]").forEach((btn) => {
    const current = btn.dataset.view === view;
    btn.classList.toggle("active", current);
    if (current) btn.setAttribute("aria-current", "page");
    else btn.removeAttribute("aria-current");
  });
  document.querySelectorAll("[data-view-section]").forEach((section) => {
    const active = section.dataset.viewSection === view || (view === "admin" && section.id === "mapView");
    section.classList.toggle("active", active);
    if (active && changed && options.animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      section.getAnimations().forEach((animation) => animation.cancel());
      section.animate(
        [{ opacity: 0.72, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: 160, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }
      );
    }
  });
  const titleMap = { dashboard: "대시보드", items: "물품 목록", map: "공간 맵", categories: "분류", admin: "관리자" };
  els.pageTitle.textContent = titleMap[view] || "GEH Lab Atlas";
  document.title = `${els.pageTitle.textContent} · GEH Lab Atlas`;
  if (changed) {
    window.scrollTo(0, 0);
    if (view === "items") renderItems();
    if (view !== "map" && view !== "admin") spaces.pause();
  }
}

function renderAll() {
  if (renderFrame) {
    cancelAnimationFrame(renderFrame);
    renderFrame = null;
  }
  if (els.itemModal.classList.contains("open")) populateLocationSelect();
  renderFilters();
  renderDashboard();
  if (state.view === "items") renderItems();
  ensureSelectedLocation();
  spaces.refresh();
  renderCategoryBoard();
  renderAdminPanel();
  hydrateIcons();
  updateConnectionUI();
}

function invalidateCaches() {
  itemsCache = null;
}

function scheduleItemSearchRender() {
  clearTimeout(searchRenderTimer);
  searchRenderTimer = setTimeout(() => {
    if (renderFrame) cancelAnimationFrame(renderFrame);
    renderFrame = requestAnimationFrame(() => {
      renderFrame = null;
      renderFilterSummary();
      renderItems();
    });
  }, 130);
}

function getItems() {
  if (itemsCache) return itemsCache;
  const items = [];
  Object.entries(inventoryRaw || {}).forEach(([bucketId, bucketValue]) => {
    if (!bucketValue || typeof bucketValue !== "object" || Array.isArray(bucketValue)) return;
    Object.entries(bucketValue).forEach(([id, raw]) => {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
      if (!("name" in raw) && !("qty" in raw) && !("usage" in raw)) return;
      items.push(normalizeItem(id, bucketId, raw));
    });
  });
  itemsCache = items.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  return itemsCache;
}

function normalizeItem(id, sourcePath, raw) {
  const locationId = normalizeLocationId(raw.locationId || sourcePath);
  const categories = normalizeCategories(raw.categories, raw.cat);
  const project = normalizeProject(raw.project || raw.relation || raw.projectRelation);
  const location = getLocation(locationId);
  const item = {
    ...raw,
    id,
    sourcePath,
    refKey: `${sourcePath}/${id}`,
    locationId,
    location,
    name: raw.name || "이름 없음",
    qty: Number.isFinite(Number(raw.qty)) ? Number(raw.qty) : 0,
    loc: raw.loc || raw.detailLocation || "",
    usage: raw.usage || raw.desc || raw.description || "",
    categories,
    cat: categories[0] || CATEGORY_NONE,
    project,
    img: raw.img || raw.image || null,
    updatedAt: raw.updatedAt || raw.createdAt || ""
  };
  // A display address may span several Firebase buckets. Never write its
  // virtual ID back into a location or use it as the item's storage path.
  const cabinet = labBenches.cabinetFor(item);
  const spot = spaces.retired(location) ? null : spaces.resolve(item);
  item.place = cabinet ? cabinetPlace(cabinet.key) : spot ? spaces.mapPlace(spot) : location;
  item.placeId = item.place.id;
  item.placeDetail = cabinet ? cabinet.side : spot?.key ? spaces.addressTitle(spot,spot.scope) :
    spot?.name || String(item.loc).replace(/(구역\s*\d+)\s*\([^()]*\)\s*$/,"$1");
  item.section = item.place.mapAddress ? spot.part || "" : item.placeDetail;
  item.address = [item.place.label, item.section].filter(Boolean).join(" · ");
  item.searchText = createItemSearchText(item);
  return item;
}

function cabinetPlace(key) {
  return { id: "cabinet/" + key, label: spaces.addressTitle({key},"laboratory"), key, icon: "flask" };
}

function searchKey(value) {
  return String(value).normalize("NFKC").toLowerCase().trim()
    .replace(/(\d)\s*(?:°\s*c|도\s*씨)\s*/g, "$1°c")
    .replace(/(\d)c\s*(?=냉장고)/g, "$1°c");
}

function createItemSearchText(item) {
  const area = item.location.type==="greenhouse"?houseZones.match(item):houseZones.explicit(item);
  return searchKey([
    item.name,
    item.loc,
    item.address,
    area ? houseZones.label(area.key) : labBenches.label(item.loc),
    /유리기구 보관장|창가 유리 수납장/.test(item.loc+" "+item.location.label)?"비커 보관함":"",
    item.usage,
    item.place.label,
    item.place.key ? "" : hierarchyText(item.location),
    getProject(item.project).label,
    ...item.categories
  ].join(" "));
}

function normalizeLocationId(value) {
  const legacyMap = {
    greenhouse_storage: "greenhouse-storage",
    greenhouseWarehouse: "greenhouse-storage",
    greenhouse: "greenhouse",
    lab_storage: "lab-storage",
    labWarehouse: "lab-storage",
    lab: "lab",
    common_equipment: "instrument",
    equipment: "instrument",
    shared: "instrument",
    secondfloor: "second-floor",
    second_floor: "second-floor",
    floor2: "second-floor",
    office: "office",
    ktng: "ktng",
    etc: "etc"
  };
  return legacyMap[value] || value || "etc";
}

function normalizeCategories(categories, cat) {
  const merged = [];
  if (Array.isArray(categories)) merged.push(...categories);
  if (typeof categories === "string") merged.push(categories);
  if (cat) merged.push(cat);

  let values = [...new Set(merged.map(normalizeCategoryName).filter(Boolean))];
  if (!values.length) return [CATEGORY_NONE];
  if (values.length > 1 && values.includes(CATEGORY_NONE)) values = values.filter((value) => value !== CATEGORY_NONE);
  return values;
}

function normalizeCategoryName(value) {
  const clean = String(value ?? "").trim();
  if (!clean) return "";
  const lower = clean.toLowerCase();
  if (["미분류", "없음", "none", "n/a", "na", "해당없음", "해당 없음"].includes(lower) || ["미분류", "없음", "해당없음", "해당 없음"].includes(clean)) {
    return CATEGORY_NONE;
  }
  return clean;
}

function normalizeProject(project) {
  const raw = String(project ?? "").trim();
  const lower = raw.toLowerCase();
  const map = {
    noji: "field",
    field: "field",
    openfield: "field",
    "노지": "field",
    greenhouse: "greenhouse",
    "온실": "greenhouse",
    all: "both",
    both: "both",
    "모두": "both",
    "전체": "both",
    none: "none",
    no: "none",
    null: "none",
    undefined: "none",
    na: "none",
    "n/a": "none",
    "없음": "none",
    "해당없음": "none",
    "해당 없음": "none",
    "미지정": "none"
  };
  return map[lower] || map[raw] || "none";
}

function rebuildCategorySet() {
  customCategories = new Set(DEFAULT_CATEGORIES);
  Object.values(settingsRaw.categories || {}).forEach((category) => {
    const label = normalizeCategoryName(category?.label || category?.name || category);
    if (label) customCategories.add(label);
  });
  getItems().forEach((item) => item.categories.forEach((category) => customCategories.add(category)));
}

function getCategoryKey(label) {
  return normalizeLocationKey(label) || "category-none";
}

function isDefaultCategory(label) {
  return DEFAULT_CATEGORIES.includes(label);
}

function getHiddenCategoryKeys() {
  return new Set(Object.entries(settingsRaw.hiddenCategories || {})
    .filter(([, value]) => Boolean(value))
    .map(([id]) => id));
}

function isCategoryHidden(label) {
  return getHiddenCategoryKeys().has(getCategoryKey(label));
}

function getCategoryCounts(items = getItems()) {
  const counts = new Map();
  items.forEach((item) => item.categories.forEach((category) => counts.set(category, (counts.get(category) || 0) + 1)));
  return counts;
}

function getCategoryRecords() {
  const counts = getCategoryCounts();
  const labels = new Set(DEFAULT_CATEGORIES);
  Object.values(settingsRaw.categories || {}).forEach((category) => {
    const label = normalizeCategoryName(category?.label || category?.name || category);
    if (label) labels.add(label);
  });
  counts.forEach((_, label) => labels.add(label));
  return [...labels].map((label) => ({
    id: getCategoryKey(label),
    label,
    count: counts.get(label) || 0,
    builtIn: isDefaultCategory(label),
    hidden: isCategoryHidden(label),
    fromItems: counts.has(label)
  })).sort((a, b) => {
    if (a.hidden !== b.hidden) return a.hidden ? 1 : -1;
    return b.count - a.count || a.label.localeCompare(b.label, "ko");
  });
}

function getActiveCategoryLabels(options = {}) {
  const { includeZero = true, includeHiddenSelected = "" } = options;
  const selected = normalizeCategoryName(includeHiddenSelected);
  return getCategoryRecords()
    .filter((record) => {
      if (record.hidden && record.label !== selected) return false;
      if (!includeZero && record.count === 0 && record.label !== selected) return false;
      return true;
    })
    .map((record) => record.label);
}

function getHiddenLocationIds() {
  return new Set(Object.entries(settingsRaw.hiddenLocations || {})
    .filter(([, value]) => Boolean(value))
    .map(([id]) => id));
}

function isDefaultLocation(id) {
  return DEFAULT_LOCATIONS.some((location) => location.id === id);
}

function normalizeLocationRecord(id, raw = {}, fallback = {}) {
  const original = raw.label || fallback.label || id || "이름 없는 공간";
  const label = id==="lab-storage" && /^실험실[ -]?창고$/.test(original) ? "물품 창고" :
    searchKey(original).replace(/\s/g,"")==="4°c냉장고"?"4℃ 냉장고":original;
  const major = cleanText(raw.major ?? raw.group ?? fallback.major ?? fallback.group) || "기타";
  const middle = cleanText(raw.middle ?? fallback.middle) || "";
  const minor = cleanText(raw.minor ?? fallback.minor) || "";
  const inferredType = inferLocationType(`${major} ${middle} ${minor} ${label}`);
  const type = ["greenhouse", "lab", "common"].includes(raw.type || fallback.type) ? (raw.type || fallback.type) : inferredType;
  const iconName = SVG[raw.icon || fallback.icon] ? (raw.icon || fallback.icon) : "location";
  return {
    ...fallback,
    ...raw,
    id,
    label,
    group: major,
    major,
    middle,
    minor,
    type,
    icon: iconName,
    desc: raw.desc || fallback.desc || "사용자 추가 보관 공간",
    image: raw.image || raw.img || fallback.image || fallback.img || null
  };
}

function cleanText(value) {
  return String(value ?? "").trim().replace(/권역$/u, "").trim();
}

function inferLocationType(value) {
  const text = String(value || "");
  if (/온실|greenhouse/i.test(text)) return "greenhouse";
  if (/실험|랩|lab|hplc|공동기기|기기실|분석/i.test(text)) return "lab";
  return "common";
}

function locationMajorValue(location) {
  return cleanText(location?.major ?? location?.group ?? "").replace(/^온실\s*\(메인\)$/,"온실") || "기타";
}

function locationMiddleValue(location) {
  return cleanText(location?.middle ?? "");
}

function locationMinorValue(location) {
  return cleanText(location?.minor ?? "");
}

function uniqueSorted(values) {
  return [...new Set(values.map(cleanText).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ko"));
}

function getLocationMajorGroups(locations = getAllLocationsFromData(), items = getItems()) {
  const counts = countBy(items, "locationId");
  const groups = new Map();
  locations.forEach((location) => {
    const label = locationMajorValue(location);
    if (!groups.has(label)) {
      groups.set(label, {
        id: normalizeLocationKey(label) || "major",
        label,
        icon: location.icon || "map",
        type: location.type || inferLocationType(label),
        itemCount: 0,
        locationCount: 0,
        locations: []
      });
    }
    const group = groups.get(label);
    group.locations.push(location);
    group.locationCount += 1;
    group.itemCount += counts.get(location.id) || 0;
  });

  return [...groups.values()].sort((a, b) => {
    const firstA = a.locations[0];
    const firstB = b.locations[0];
    const order = sortLocations(firstA, firstB);
    return order || a.label.localeCompare(b.label, "ko");
  });
}

function ensureSelectedMapMajor(groups = null) {
  const sourceGroups = groups || getLocationMajorGroups();
  if (!sourceGroups.length) {
    state.selectedMapMajor = "";
    return "";
  }
  if (!sourceGroups.some((group) => group.label === state.selectedMapMajor)) {
    state.selectedMapMajor = sourceGroups[0].label;
  }
  return state.selectedMapMajor;
}

function getHierarchySuggestionLists({ major = "", middle = "" } = {}) {
  const locations = getAdminLocations();
  const selectedMajor = cleanText(major);
  const selectedMiddle = cleanText(middle);
  const majors = uniqueSorted(locations.map(locationMajorValue));
  const majorScoped = selectedMajor ? locations.filter((location) => locationMajorValue(location) === selectedMajor) : locations;
  const middles = uniqueSorted(majorScoped.map(locationMiddleValue));
  const middleScoped = selectedMiddle
    ? majorScoped.filter((location) => locationMiddleValue(location) === selectedMiddle)
    : majorScoped;
  const minors = uniqueSorted(middleScoped.map(locationMinorValue));
  return { majors, middles, minors };
}

function populateDatalist(datalist, values) {
  if (!datalist) return;
  datalist.innerHTML = values.map((value) => `<option value="${escapeAttr(value)}"></option>`).join("");
}

function renderHierarchyChips(container, values, fieldName) {
  if (!container) return;
  container.innerHTML = values.length
    ? values.slice(0, 18).map((value) => `<button class="hierarchy-suggestion-chip" type="button" data-location-hierarchy-field="${escapeAttr(fieldName)}" data-location-hierarchy-value="${escapeAttr(value)}">${escapeHtml(value)}</button>`).join("")
    : `<span class="hierarchy-empty">기존 목록 없음</span>`;
}

function updateLocationHierarchyOptions() {
  const major = els.locationGroupInput?.value || "";
  const middle = els.locationMiddleInput?.value || "";
  const { majors, middles, minors } = getHierarchySuggestionLists({ major, middle });
  populateDatalist(els.locationMajorSuggestions, majors);
  populateDatalist(els.locationMiddleSuggestions, middles);
  populateDatalist(els.locationMinorSuggestions, minors);
  renderHierarchyChips(els.locationMajorChips, majors, "major");
  renderHierarchyChips(els.locationMiddleChips, middles, "middle");
  renderHierarchyChips(els.locationMinorChips, minors, "minor");
}

function applyLocationHierarchySuggestion(field, value) {
  if (!value) return;
  if (field === "major" && els.locationGroupInput) els.locationGroupInput.value = value;
  if (field === "middle" && els.locationMiddleInput) els.locationMiddleInput.value = value;
  if (field === "minor" && els.locationSmallInput) els.locationSmallInput.value = value;
  updateLocationHierarchyOptions();
}

function hierarchyParts(location) {
  return [locationMajorValue(location), locationMiddleValue(location), locationMinorValue(location)]
    .map(cleanText)
    .filter(Boolean);
}

function hierarchyText(location, fallback = "미분류 공간") {
  const parts = hierarchyParts(location);
  return parts.length ? parts.join(" › ") : fallback;
}

function locationOptionLabel(location) {
  const sub = hierarchyParts(location).slice(1).join(" › ");
  return sub ? `${sub} · ${location.label}` : location.label;
}

function getConfiguredLocations() {
  const hiddenIds = getHiddenLocationIds();
  const overrides = settingsRaw.locations || {};
  const defaultLocations = DEFAULT_LOCATIONS
    .filter((location) => !hiddenIds.has(location.id))
    .map((location) => normalizeLocationRecord(location.id, overrides[location.id] || {}, { ...location, builtIn: true }));

  const customLocations = Object.entries(overrides)
    .filter(([id]) => !isDefaultLocation(id) && !hiddenIds.has(id))
    .map(([id, raw]) => normalizeLocationRecord(id, raw, { builtIn: false }));

  return [...defaultLocations, ...customLocations].sort(sortLocations);
}

function getAdminLocations() {
  const hiddenIds = getHiddenLocationIds();
  const overrides = settingsRaw.locations || {};
  const defaultLocations = DEFAULT_LOCATIONS.map((location) => ({
    ...normalizeLocationRecord(location.id, overrides[location.id] || {}, { ...location, builtIn: true }),
    hidden: hiddenIds.has(location.id)
  }));
  const customLocations = Object.entries(overrides)
    .filter(([id]) => !isDefaultLocation(id))
    .map(([id, raw]) => ({ ...normalizeLocationRecord(id, raw, { builtIn: false }), hidden: hiddenIds.has(id) }));
  return [...defaultLocations, ...customLocations].sort(sortLocations);
}

function sortLocations(a, b) {
  const orderA = DEFAULT_LOCATIONS.findIndex((location) => location.id === a.id);
  const orderB = DEFAULT_LOCATIONS.findIndex((location) => location.id === b.id);
  const safeA = orderA === -1 ? 1000 : orderA;
  const safeB = orderB === -1 ? 1000 : orderB;
  return safeA - safeB || a.label.localeCompare(b.label, "ko");
}

function getLocation(id) {
  const normalizedId = normalizeLocationId(id);
  const configured = getConfiguredLocations().find((location) => location.id === normalizedId);
  if (configured) return configured;
  const defaultLocation = DEFAULT_LOCATIONS.find((location) => location.id === normalizedId);
  if (defaultLocation) return { ...defaultLocation, hidden: true };
  return {
    id: normalizedId,
    label: normalizedId || "기타",
    group: "기타",
    major: "기타",
    middle: "사용자 데이터",
    minor: "",
    type: inferLocationType(normalizedId),
    icon: "location",
    desc: "사용자 데이터에 존재하는 보관 장소"
  };
}

function getAllLocationsFromData() {
  const locations = getConfiguredLocations();
  const ids = new Set(locations.map((location) => location.id));
  getItems().forEach((item) => ids.add(item.locationId));
  return [...ids].map(getLocation).sort(sortLocations);
}

function getMapLocations() {
  const locations = getAllLocationsFromData();
  const groups = getLocationMajorGroups(locations);
  const selectedMajor = ensureSelectedMapMajor(groups);
  return selectedMajor ? locations.filter((location) => locationMajorValue(location) === selectedMajor) : locations;
}

function ensureSelectedLocation() {
  const locations = getMapLocations();
  if (!locations.some((location) => location.id === state.selectedMapLocation)) {
    state.selectedMapLocation = locations[0]?.id || "etc";
  }
}

function getProject(projectId) {
  const normalized = normalizeProject(projectId);
  return PROJECTS.find((project) => project.id === normalized) || PROJECTS.find((project) => project.id === "none") || PROJECTS[0];
}

function countProjectItems(items, projectId) {
  if (projectId === "field") return items.filter((item) => ["field", "both"].includes(item.project)).length;
  if (projectId === "greenhouse") return items.filter((item) => ["greenhouse", "both"].includes(item.project)).length;
  return items.filter((item) => item.project === projectId).length;
}

function itemMatchesFilters(item) {
  if (state.locationFilter !== "all" && item.placeId !== state.locationFilter) return false;
  if (state.categoryFilter !== "all" && !item.categories.includes(state.categoryFilter)) return false;
  if (state.projectFilter !== "all") {
    if (state.projectFilter === "field" && !["field", "both"].includes(item.project)) return false;
    else if (state.projectFilter === "greenhouse" && !["greenhouse", "both"].includes(item.project)) return false;
    else if (state.projectFilter === "both" && item.project !== "both") return false;
    else if (state.projectFilter === "none" && item.project !== "none") return false;
  }
  if (!state.search) return true;
  return item.searchText.includes(state.search);
}

function getFilteredItems() {
  return getItems().filter(itemMatchesFilters);
}

function renderFilters() {
  const items = getItems();
  const locationCounts = countBy(items, "placeId");
  const categoryCounts = getCategoryCounts(items);
  const visibleLocations = inventoryPlaces(items).filter((location) => {
    const count = locationCounts.get(location.id) || 0;
    return count > 0 || state.locationFilter === location.id || state.selectedMapLocation === location.id;
  });
  const visibleCategories = getActiveCategoryLabels({ includeZero: false, includeHiddenSelected: state.categoryFilter });

  els.locationFilterBar.innerHTML = [
    filterChip("전체", "all", state.locationFilter, "location", items.length, "location-filter"),
    ...visibleLocations.map((location) => filterChip(location.label, location.id, state.locationFilter, location.icon, locationCounts.get(location.id) || 0, "location-filter"))
  ].join("");

  els.projectFilterBar.innerHTML = [
    filterChip("전체", "all", state.projectFilter, "layers", items.length, "project-filter"),
    ...PROJECTS.map((project) => filterChip(project.label, project.id, state.projectFilter, project.icon, countProjectItems(items, project.id), "project-filter"))
  ].join("");

  els.categoryFilterBar.innerHTML = [
    filterChip("전체", "all", state.categoryFilter, "tags", items.length, "category-filter"),
    ...visibleCategories.map((category) => filterChip(category, category, state.categoryFilter, "tags", categoryCounts.get(category) || 0, "category-filter"))
  ].join("");
  renderFilterSummary();
}

function filterChip(label, value, current, iconName, count, dataName) {
  const attr = `data-${dataName}`;
  const selected = current === value;
  return `<button class="chip ${selected ? "active" : ""}" type="button" ${attr}="${escapeAttr(value)}" aria-pressed="${selected}">
    ${icon(iconName)}<span>${escapeHtml(label)}</span><span class="count">${count}</span>
  </button>`;
}

function renderFilterSummary() {
  const active = [];
  if (state.search) active.push(`검색 “${els.searchInput.value.trim()}”`);
  if (state.locationFilter !== "all") active.push(`장소 ${inventoryPlaces(getItems()).find(l=>l.id===state.locationFilter)?.label || "선택한 장소"}`);
  if (state.projectFilter !== "all") active.push(`과제 ${getProject(state.projectFilter).label}`);
  if (state.categoryFilter !== "all") active.push(`분류 ${state.categoryFilter}`);
  els.activeFilterText.textContent = active.length ? `적용 중: ${active.join(" · ")}` : "적용된 검색·필터 없음";
  els.clearFiltersBtn.hidden = active.length === 0;
}

function clearFilterValues() {
  state.search = "";
  state.locationFilter = "all";
  state.projectFilter = "all";
  state.categoryFilter = "all";
  els.searchInput.value = "";
}

function resetSearchAndFilters() {
  clearFilterValues();
  renderFilters();
  renderItems();
  els.searchInput.focus({ preventScroll: true });
  showToast("검색과 필터를 초기화했습니다.", "info");
}

function renderDashboard() {
  if (!inventoryLoaded) {
    const message = firebaseError ? "Firebase 연결 오류로 현황을 불러오지 못했습니다." : "물품 현황을 불러오는 중입니다.";
    els.statGrid.innerHTML = Array.from({ length: 4 }, () => `<article class="stat-card is-loading" aria-hidden="true"><span></span><strong></strong><small></small></article>`).join("");
    els.dashboardMap.innerHTML = `<div class="empty-note ${firebaseError ? "error" : ""}">${message}</div>`;
    els.attentionList.innerHTML = `<div class="empty-note ${firebaseError ? "error" : ""}">${message}</div>`;
    return;
  }
  const items = getItems();
  const stats = calculateStats(items);
  els.statGrid.innerHTML = [
    statCard("전체 물품", stats.total, `총 수량 ${stats.quantityTotal.toLocaleString()}개`, "boxes"),
    statCard("사용 중인 공간", stats.activeLocations, `${getConfiguredLocations().length}개 관리 장소`, "map"),
    statCard("확인 필요", stats.lowStock, "수량 1개 이하", "alert"),
    statCard("분류 수", stats.categoryCount, "물품에 사용 중인 분류", "tags")
  ].join("");

  const topLocations = getLocationsWithCounts(items).slice(0, 6);
  els.dashboardMap.innerHTML = topLocations.length
    ? topLocations.map(({ location, count }) => miniZone(location, count, items.length)).join("")
    : `<div class="empty-note">아직 등록된 물품이 없습니다.</div>`;

  const attention = items.filter((item) => item.qty <= 1).sort((a, b) => a.qty - b.qty).slice(0, 6);
  els.attentionList.innerHTML = attention.length
    ? attention.map(compactItem).join("")
    : `<div class="empty-note">수량 확인이 필요한 물품이 없습니다.</div>`;
}

function calculateStats(items) {
  const activeLocations = new Set(items.map((item) => item.placeId)).size;
  const categories = new Set();
  let quantityTotal = 0;
  let lowStock = 0;
  items.forEach((item) => {
    quantityTotal += item.qty;
    if (item.qty <= 1) lowStock += 1;
    item.categories.forEach((category) => categories.add(category));
  });
  return { total: items.length, quantityTotal, activeLocations, lowStock, categoryCount: categories.size };
}

function statCard(label, value, sub, iconName) {
  return `<article class="stat-card">
    <div class="stat-top"><span>${escapeHtml(label)}</span><span class="stat-icon">${icon(iconName)}</span></div>
    <div class="stat-value">${Number(value).toLocaleString()}</div>
    <div class="stat-sub">${escapeHtml(sub)}</div>
  </article>`;
}

function inventoryPlaces(items) {
  const places = new Map(getAllLocationsFromData().map(l => [l.id,l]));
  for (const item of items) places.set(item.placeId,item.place);
  return [...places.values()];
}

function getLocationsWithCounts(items) {
  const counts = countBy(items, "placeId");
  return inventoryPlaces(items).filter(l => counts.has(l.id))
    .map((location) => ({ location, count: counts.get(location.id) || 0 }))
    .sort((a, b) => b.count - a.count || a.location.label.localeCompare(b.location.label, "ko"));
}

function miniZone(location, count, total) {
  const share = total ? 100 * count / total : 0;
  const target = location.mapAddress ? `data-place-match="${location.locationId}" data-address="${escapeAttr(location.mapAddress)}"` :
    location.key ? `data-place-match="lab" data-address="${escapeAttr(location.key)}"` :
    `${spaces.retired(location) ? "data-location-filter" : "data-map-location"}="${escapeAttr(location.id)}"`;
  return `<button class="distribution" type="button" ${target}>
    <span class="distribution-name">${icon(location.icon)}${escapeHtml(location.label)}</span>
    <span class="distribution-bar"><i style="width:${share}%"></i></span>
    <strong>${count}개</strong>${icon("next")}
  </button>`;
}

function renderItems() {
  const places=document.getElementById("placeMatches");
  places.innerHTML=state.search?spaces.searchPlaces(state.search):"";
  places.hidden=!places.childElementCount;
  const items = getFilteredItems();
  const total = getItems().length;
  const hasQuery = Boolean(state.search || state.locationFilter !== "all" || state.projectFilter !== "all" || state.categoryFilter !== "all");
  els.listMeta.textContent = inventoryLoaded
    ? `${total.toLocaleString()}개 중 ${items.length.toLocaleString()}개 표시`
    : firebaseError
      ? "연결 오류로 물품을 표시할 수 없습니다."
      : "물품 데이터를 불러오는 중입니다.";
  els.itemGrid.innerHTML = items.length
    ? items.map(itemCard).join("")
    : `<div class="empty-note ${firebaseError ? "error" : ""}" style="grid-column: 1 / -1;">${firebaseError
      ? "Firebase 연결을 확인한 뒤 다시 시도해주세요."
      : !inventoryLoaded
        ? "물품 데이터를 불러오는 중입니다."
        : total === 0
          ? "아직 등록된 물품이 없습니다."
          : hasQuery
            ? "현재 검색·필터 조건에 맞는 물품이 없습니다."
            : "표시할 물품이 없습니다."}</div>`;
  if (recentItemRef && recentItemNeedsFocus && state.view === "items") {
    requestAnimationFrame(() => {
      const item = els.itemGrid.querySelector(`[data-item-ref="${cssEscape(recentItemRef)}"]`);
      if (item) {
        item.focus({ preventScroll: false });
        recentItemNeedsFocus = false;
      }
    });
  }
}

function itemCard(item) {
  const project = getProject(item.project);
  const media = item.img
    ? `<img src="${escapeAttr(item.img)}" alt="" loading="lazy" decoding="async" data-image-fallback data-fallback-label="${escapeAttr(firstChar(item.name))}">`
    : icon("box");
  const location = escapeHtml(item.place.label);
  return `<button class="inventory-row item-card ${recentItemRef === item.refKey ? "is-recent" : ""}" type="button" data-item-ref="${escapeAttr(item.refKey)}">
    <span class="stock-pic">${media}</span>
    <span class="stock-name"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.categories.join(" · ") || "미분류")}</small></span>
    <span class="stock-place"><strong>${location}</strong><small>${escapeHtml(item.section || (item.place.key ? "실험실" : item.place.mapAddress ? "" : "세부 위치 미지정"))}</small></span>
    <span class="stock-project">${icon(project.icon)}${escapeHtml(project.label)}</span>
    <strong class="stock-qty">${item.qty.toLocaleString()}개</strong>
    ${icon("next")}
  </button>`;
}

function compactItem(item, selected = false) {
  const thumb = item.img
    ? `<img src="${escapeAttr(item.img)}" alt="" loading="lazy" decoding="async" data-image-fallback data-fallback-label="${escapeAttr(firstChar(item.name))}">`
    : escapeHtml(firstChar(item.name));
  return `<button class="compact-item" type="button" ${selected===true?"data-item-detail":""} data-item-ref="${escapeAttr(item.refKey)}">
    <span class="compact-thumb" style="${item.img ? "" : `background:${placeholderGradient(item.name)}`}">${thumb}</span>
    <span class="compact-main">
      <strong>${escapeHtml(item.name)}</strong>
      <span>${escapeHtml(item.address)}</span>
    </span>
    <span class="compact-qty">${item.qty.toLocaleString()}개${selected===true?" · 상세 보기":""}</span>
  </button>`;
}

function renderCategoryBoard() {
  const records = getCategoryRecords();
  const addPanel = `<article class="category-admin-card editable-only">
    <h3>분류 추가</h3>
    <p>필터와 물품 등록 화면에 사용할 분류를 관리합니다. 삭제한 분류는 숨김 처리되며 복구할 수 있습니다.</p>
    <div class="inline-add always-inline">
      <input id="categoryAdminInput" type="text" placeholder="예: HPLC 분석 / 흡광도 분석 / 해당 없음" />
      <button class="btn primary small" type="button" data-save-category>추가</button>
    </div>
  </article>`;

  const cards = records.length
    ? records.map(categoryCard).join("")
    : `<div class="empty-note">분류가 없습니다.</div>`;

  els.categoryBoard.innerHTML = addPanel + cards;
}

function categoryCard(record) {
  const status = record.hidden ? "숨김" : record.builtIn ? "기본" : "추가";
  const actions = record.hidden
    ? `<button class="btn primary small editable-only" type="button" data-restore-category="${escapeAttr(record.label)}">복구</button>`
    : `<button class="btn ghost small" type="button" data-category-filter="${escapeAttr(record.label)}">이 분류 보기</button>
       <button class="btn danger small editable-only" type="button" data-delete-category="${escapeAttr(record.label)}">삭제</button>`;
  return `<article class="category-card ${record.hidden ? "is-hidden" : ""}">
    <div class="category-card-top">
      <strong>${escapeHtml(record.label)}</strong>
      <span class="location-kind-badge">${status}</span>
    </div>
    <span>${record.count.toLocaleString()}개 물품에 사용 중</span>
    <div class="category-card-actions">${actions}</div>
  </article>`;
}

function renderAdminPanel() {
  if (!canEdit() || !els.adminStatusPanel || !els.locationManageList) return;
  renderArchive();
  document.getElementById("atlasManage").innerHTML=spaces.management();
  const items = getItems();
  const editable = canEdit();
  const loggedIn = Boolean(currentUser);
  const firebaseIssue = Boolean(firebaseError && (!firebaseReady || !inventoryLoaded || !settingsLoaded));
  const statusTitle = firebaseIssue ? "Firebase 연결 실패" : editable ? "관리자 모드" : loggedIn ? "읽기 전용 계정" : "로그인 필요";
  const statusDesc = firebaseIssue
    ? "화면 전환과 테마 변경은 사용할 수 있지만, Google 로그인과 Firebase 저장은 연결 복구 후 가능합니다."
    : "일반 구성원은 물품만 추가·수정·이동할 수 있습니다. 삭제와 가구 배치는 관리자만 가능합니다.";

  const itemsByLocation = items.reduce((acc, item) => {
    if (!acc.has(item.locationId)) acc.set(item.locationId, []);
    acc.get(item.locationId).push(item);
    return acc;
  }, new Map());
  const locations = getAdminLocations();
  if (!locations.some((location) => location.id === state.selectedAdminLocation)) {
    state.selectedAdminLocation = locations.find((location) => !location.hidden)?.id || locations[0]?.id || "";
  }
  const selectedLocation = locations.find((location) => location.id === state.selectedAdminLocation) || locations[0] || null;

  els.adminStatusPanel.innerHTML = `<div class="admin-status-card compact">
    <div class="admin-status-top">
      <span class="admin-status-icon">${icon(editable ? "shield" : "lock")}</span>
      <div>
        <span class="eyebrow">Access Control</span>
        <h3>${statusTitle}</h3>
      </div>
    </div>
    <p>${escapeHtml(statusDesc)}</p>
    <div class="admin-pill-row">
      <span class="admin-pill ${loggedIn ? "ok" : "warn"}">${icon(loggedIn ? "user" : "lock")}${loggedIn ? escapeHtml(currentUser.email || "Google 사용자") : "로그인 안 됨"}</span>
      <span class="admin-pill ${editable ? "ok" : "warn"}">${icon(editable ? "check" : "lock")}${editable ? "편집 가능" : "읽기 전용"}</span>
      <span class="admin-pill">${icon("map")}${getConfiguredLocations().length}개 활성 공간</span>
      <span class="admin-pill">${icon("boxes")}${items.length}개 물품</span>
    </div>
  </div>
  <div class="admin-space-tab-panel">
    <div class="admin-space-tab-head">
      <span class="eyebrow">Spaces</span>
      <strong>공간 탭</strong>
    </div>
    <div class="admin-space-tabs">
      ${locations.length ? locations.map((location) => adminLocationTab(location, itemsByLocation.get(location.id) || [])).join("") : `<div class="empty-note">등록된 공간이 없습니다.</div>`}
    </div>
  </div>`;

  els.locationManageList.innerHTML = selectedLocation
    ? locationManageDetail(selectedLocation, itemsByLocation.get(selectedLocation.id) || [])
    : `<div class="empty-note">왼쪽에서 공간을 선택해주세요.</div>`;
}

function adminLocationTab(location, locationItems) {
  const active = state.selectedAdminLocation === location.id;
  const photo = location.image
    ? `<span class="admin-space-tab-icon has-photo"><img src="${escapeAttr(location.image)}" alt="${escapeAttr(location.label)} 위치 사진" loading="lazy" decoding="async" data-image-fallback data-fallback-label="${escapeAttr(firstChar(location.label))}"></span>`
    : `<span class="admin-space-tab-icon">${icon(location.icon)}</span>`;
  return `<button class="admin-space-tab ${active ? "active" : ""} ${location.hidden ? "is-hidden" : ""}" type="button" data-admin-location-tab="${escapeAttr(location.id)}" aria-pressed="${active}">
    ${photo}
    <span class="admin-space-tab-main">
      <strong>${escapeHtml(location.label)}</strong>
      <em>${escapeHtml(hierarchyText(location))}</em>
    </span>
    <span class="admin-space-tab-count">${locationItems.length.toLocaleString()}</span>
  </button>`;
}

function locationManageDetail(location, locationItems) {
  const count = locationItems.length;
  const kind = location.builtIn ? "기본" : "추가";
  const actions = location.hidden
    ? `<button class="btn primary small editable-only" type="button" data-restore-location="${escapeAttr(location.id)}">복구</button>`
    : `<button class="btn ghost small editable-only" type="button" data-edit-location="${escapeAttr(location.id)}">공간 수정</button>
       <button class="btn danger small editable-only" type="button" data-delete-location="${escapeAttr(location.id)}">공간 삭제</button>`;
  const photo = location.image
    ? `<div class="location-detail-photo"><img src="${escapeAttr(location.image)}" alt="${escapeAttr(location.label)} 위치 사진" loading="lazy" decoding="async" data-image-fallback data-fallback-label="위치 사진 없음"></div>`
    : "";
  const itemList = count
    ? `<div class="location-item-list detail-list">
        ${locationItems.map(adminLocationItem).join("")}
      </div>`
    : `<div class="location-item-list empty">등록된 물품이 없습니다.</div>`;
  return `<article class="location-manage-detail ${location.hidden ? "is-hidden" : ""}">
    <div class="location-detail-head">
      ${photo}
      <div class="location-detail-main">
        <span class="eyebrow">${escapeHtml(hierarchyText(location))}</span>
        <h3>${escapeHtml(location.label)}</h3>
        <p>${escapeHtml(location.desc)}</p>
        <div class="admin-pill-row">
          <span class="location-kind-badge">${location.hidden ? "숨김" : kind}</span>
          <span class="location-count-badge">${count.toLocaleString()}개 물품</span>
        </div>
      </div>
    </div>
    <div class="location-detail-actions">
      <button class="btn ghost small" type="button" data-location-filter="${escapeAttr(location.id)}">이 공간 물품 보기</button>
      ${actions}
    </div>
    ${itemList}
  </article>`;
}

function adminLocationItem(item) {
  const thumb = item.img
    ? `<img src="${escapeAttr(item.img)}" alt="${escapeAttr(item.name)}" loading="lazy" decoding="async" data-image-fallback data-fallback-label="${escapeAttr(firstChar(item.name))}">`
    : escapeHtml(firstChar(item.name));
  return `<button class="location-item-row" type="button" data-item-ref="${escapeAttr(item.refKey)}">
    <span class="location-item-thumb" style="${item.img ? "" : `background:${placeholderGradient(item.name)}`}">${thumb}</span>
    <span class="location-item-main">
      <strong>${escapeHtml(item.name)}</strong>
      <em>${escapeHtml(item.place.key ? item.address : item.placeDetail || "세부 위치 미지정")}</em>
    </span>
    <span class="location-item-qty">${item.qty.toLocaleString()}개</span>
  </button>`;
}

function openLocationModal(location = null) {
  if (!canEdit()) {
    showDialog("관리자 로그인 필요", "공간을 추가·수정하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }

  editingLocationId = location?.id || null;
  els.locationModalTitle.textContent = location ? "공간 수정" : "공간 추가";
  els.locationNameInput.value = location?.label || "";
  els.locationGroupInput.value = location?.major || location?.group || state.selectedMapMajor || "기타";
  if (els.locationMiddleInput) els.locationMiddleInput.value = location?.middle || "";
  if (els.locationSmallInput) els.locationSmallInput.value = location?.minor || "";
  if (els.locationTypeSelect) els.locationTypeSelect.value = location?.type || inferLocationType(`${location?.major || location?.group || ""} ${location?.label || ""}`);
  els.locationIconSelect.value = location?.icon || "location";
  els.locationDescInput.value = location?.desc || "";
  tempLocationImageData = location?.image || "";
  els.locationImageUrlInput.value = tempLocationImageData && !String(tempLocationImageData).startsWith("data:") ? tempLocationImageData : "";
  renderLocationImagePreview(tempLocationImageData);
  updateLocationHierarchyOptions();
  openModal("locationModal", { initialFocus: els.locationNameInput });
}

function setButtonBusy(button, busy, label = "저장 중...") {
  if (!button) return () => {};
  const previousHtml = button.innerHTML;
  const previousDisabled = button.disabled;
  if (busy) {
    button.disabled = true;
    button.dataset.busy = "true";
    button.setAttribute("aria-busy", "true");
    button.innerHTML = `<span class="button-spinner" aria-hidden="true"></span><span>${escapeHtml(label)}</span>`;
  }
  return () => {
    button.disabled = previousDisabled;
    delete button.dataset.busy;
    button.removeAttribute("aria-busy");
    button.innerHTML = previousHtml;
  };
}

function beginOperation(key, button, label) {
  if (activeOperations.has(key)) return () => {};
  activeOperations.add(key);
  const restoreButton = setButtonBusy(button, true, label);
  let finished = false;
  const restore = () => {
    if (finished) return;
    finished = true;
    activeOperations.delete(key);
    restoreButton();
    if (button) buttonRestoreMap.delete(button);
  };
  if (button) buttonRestoreMap.set(button, restore);
  return restore;
}

function endOperation(key, button) {
  const restore = button ? buttonRestoreMap.get(button) : null;
  if (restore) restore();
  else activeOperations.delete(key);
}

async function saveLocation() {
  if (activeOperations.has("save-location")) return;
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "공간을 저장하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }

  const label = els.locationNameInput.value.trim();
  if (!label) {
    showDialog("입력 필요", "공간 이름을 입력해주세요.", { alertOnly: true });
    els.locationNameInput.focus();
    return;
  }

  const id = editingLocationId || createLocationId(label);
  const wasEditing = Boolean(editingLocationId);
  const now = new Date().toISOString();
  const previous = (settingsRaw.locations || {})[id] || {};
  const major = cleanText(els.locationGroupInput.value) || "기타";
  const middle = cleanText(els.locationMiddleInput?.value) || "";
  const minor = cleanText(els.locationSmallInput?.value) || "";
  const autoType = inferLocationType(`${major} ${middle} ${minor} ${label}`);
  const payload = {
    label,
    group: major,
    major,
    middle,
    minor,
    type: autoType,
    icon: els.locationIconSelect.value || "location",
    desc: els.locationDescInput.value.trim() || "사용자 추가 보관 공간",
    image: tempLocationImageData || normalizedUrlValue(els.locationImageUrlInput.value) || null,
    createdAt: previous.createdAt || now,
    createdBy: previous.createdBy || currentUser?.email || "",
    updatedAt: now,
    updatedBy: currentUser?.email || ""
  };

  const restoreSaveButton = beginOperation("save-location", els.saveLocationBtn, "공간 저장 중...");
  try {
    await dbSet(`settings/locations/${id}`, payload);
    await dbRemove(`settings/hiddenLocations/${id}`);
    settingsRaw.locations = { ...(settingsRaw.locations || {}), [id]: payload };
    if (settingsRaw.hiddenLocations) delete settingsRaw.hiddenLocations[id];
    invalidateCaches();
    state.selectedMapMajor = major;
    state.selectedMapLocation = id;
    state.selectedAdminLocation = id;
    closeModal("locationModal");
    renderAll();
    showToast(`「${label}」 공간을 ${wasEditing ? "수정" : "추가"}했습니다.`, "success");
  } catch (error) {
    console.error("공간 저장 실패", error);
    showDialog("공간 저장 실패", friendlyFirebaseError(error, "공간을 저장하지 못했습니다. 입력 내용은 그대로 유지됩니다."), { alertOnly: true });
  } finally {
    restoreSaveButton();
  }
}

async function deleteLocation(locationId, button = null) {
  const operationKey = `delete-location:${locationId}`;
  if (activeOperations.has(operationKey)) return;
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "공간을 삭제하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }

  const location = getLocation(locationId);
  const count = getItems().filter((item) => item.locationId === locationId).length;
  if (count > 0) {
    showDialog("삭제 불가", `「${location.label}」 공간에 등록된 물품이 ${count.toLocaleString()}개 있습니다.
먼저 해당 물품의 보관 장소를 다른 공간으로 옮긴 뒤 삭제해주세요.`, { alertOnly: true });
    return;
  }

  const ok = await showDialog("공간 삭제", `「${location.label}」 공간을 삭제하시겠습니까?`);
  if (!ok) return;

  const restore = beginOperation(operationKey, button, "삭제 중...");
  try {
    await dbSet(`settings/hiddenLocations/${locationId}`, true);
    settingsRaw.hiddenLocations = { ...(settingsRaw.hiddenLocations || {}), [locationId]: true };
    if (state.locationFilter === locationId) state.locationFilter = "all";
    if (state.selectedMapLocation === locationId) ensureSelectedLocation();
    if (state.selectedAdminLocation === locationId) state.selectedAdminLocation = getAdminLocations().find((location) => !location.hidden)?.id || "";
    invalidateCaches();
    ensureSelectedMapMajor();
    ensureSelectedLocation();
    renderAll();
    showToast(`「${location.label}」 공간을 삭제했습니다.`, "success");
  } catch (error) {
    console.error("공간 삭제 실패", error);
    showDialog("공간 삭제 실패", friendlyFirebaseError(error, "공간을 삭제하지 못했습니다."), { alertOnly: true });
  } finally {
    restore();
  }
}

async function restoreLocation(locationId, button = null) {
  const operationKey = `restore-location:${locationId}`;
  if (activeOperations.has(operationKey)) return;
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "공간을 복구하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }

  const restore = beginOperation(operationKey, button, "복구 중...");
  try {
    await dbRemove(`settings/hiddenLocations/${locationId}`);
    if (settingsRaw.hiddenLocations) delete settingsRaw.hiddenLocations[locationId];
    invalidateCaches();
    state.selectedMapMajor = locationMajorValue(getLocation(locationId));
    state.selectedMapLocation = locationId;
    state.selectedAdminLocation = locationId;
    renderAll();
    showToast(`「${getLocation(locationId).label}」 공간을 복구했습니다.`, "success");
  } catch (error) {
    console.error("공간 복구 실패", error);
    showDialog("공간 복구 실패", friendlyFirebaseError(error, "공간을 복구하지 못했습니다."), { alertOnly: true });
  } finally {
    restore();
  }
}

async function saveCategoryFromBoard(button = null) {
  if (activeOperations.has("save-category")) return;
  if (!button) button = els.categoryBoard?.querySelector("[data-save-category]") || null;
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "분류를 추가하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }

  const input = document.getElementById("categoryAdminInput");
  const label = normalizeCategoryName(input?.value || "");
  if (!label) {
    showDialog("입력 필요", "추가할 분류 이름을 입력해주세요.", { alertOnly: true });
    input?.focus();
    return;
  }

  const id = getCategoryKey(label);
  const now = new Date().toISOString();
  const payload = {
    label,
    createdAt: settingsRaw.categories?.[id]?.createdAt || now,
    createdBy: settingsRaw.categories?.[id]?.createdBy || currentUser?.email || "",
    updatedAt: now,
    updatedBy: currentUser?.email || ""
  };

  const restore = beginOperation("save-category", button, "추가 중...");
  try {
    await dbSet(`settings/categories/${id}`, payload);
    await dbRemove(`settings/hiddenCategories/${id}`);
    settingsRaw.categories = { ...(settingsRaw.categories || {}), [id]: payload };
    if (settingsRaw.hiddenCategories) delete settingsRaw.hiddenCategories[id];
    customCategories.add(label);
    if (input) input.value = "";
    renderAll();
    showToast(`「${label}」 분류를 추가했습니다.`, "success");
  } catch (error) {
    console.error("분류 저장 실패", error);
    showDialog("분류 저장 실패", friendlyFirebaseError(error, "분류를 저장하지 못했습니다. 입력 내용은 그대로 유지됩니다."), { alertOnly: true });
  } finally {
    restore();
  }
}

async function deleteCategory(label, button = null) {
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "분류를 삭제하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }
  const normalized = normalizeCategoryName(label);
  if (!normalized) return;
  const operationKey = `delete-category:${getCategoryKey(normalized)}`;
  if (activeOperations.has(operationKey)) return;
  if (normalized === CATEGORY_NONE) {
    const okNone = await showDialog("분류 숨김", "「해당 없음」도 숨길 수 있지만, 분류가 없는 물품은 계속 해당 없음으로 저장됩니다. 숨기시겠습니까?");
    if (!okNone) return;
  } else {
    const count = getCategoryCounts().get(normalized) || 0;
    const ok = await showDialog("분류 삭제", `「${normalized}」 분류를 숨기시겠습니까?${count ? `\n현재 ${count.toLocaleString()}개 물품에 사용 중인 값은 삭제하지 않고 카드 태그로만 유지됩니다.` : ""}`);
    if (!ok) return;
  }

  const id = getCategoryKey(normalized);
  const restore = beginOperation(operationKey, button, "삭제 중...");
  try {
    await dbSet(`settings/hiddenCategories/${id}`, true);
    settingsRaw.hiddenCategories = { ...(settingsRaw.hiddenCategories || {}), [id]: true };
    if (state.categoryFilter === normalized) state.categoryFilter = "all";
    renderAll();
    showToast(`「${normalized}」 분류를 숨겼습니다.`, "success");
  } catch (error) {
    console.error("분류 삭제 실패", error);
    showDialog("분류 삭제 실패", friendlyFirebaseError(error, "분류를 숨기지 못했습니다."), { alertOnly: true });
  } finally {
    restore();
  }
}

async function restoreCategory(label, button = null) {
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "분류를 복구하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }
  const normalized = normalizeCategoryName(label);
  if (!normalized) return;
  const id = getCategoryKey(normalized);
  const operationKey = `restore-category:${id}`;
  if (activeOperations.has(operationKey)) return;
  const restore = beginOperation(operationKey, button, "복구 중...");
  try {
    await dbRemove(`settings/hiddenCategories/${id}`);
    if (settingsRaw.hiddenCategories) delete settingsRaw.hiddenCategories[id];
    customCategories.add(normalized);
    renderAll();
    showToast(`「${normalized}」 분류를 복구했습니다.`, "success");
  } catch (error) {
    console.error("분류 복구 실패", error);
    showDialog("분류 복구 실패", friendlyFirebaseError(error, "분류를 복구하지 못했습니다."), { alertOnly: true });
  } finally {
    restore();
  }
}

function createLocationId(label) {
  const base = normalizeLocationKey(label) || `space-${Date.now()}`;
  const existingIds = new Set(getAdminLocations().map((location) => location.id));
  if (!existingIds.has(base)) return base;
  let index = 2;
  while (existingIds.has(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

function classToken(value) {
  return normalizeLocationKey(value) || "custom";
}

function normalizeLocationKey(label) {
  return String(label || "")
    .trim()
    .toLowerCase()
    .replace(/[.#$\/\[\]]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/[^\p{L}\p{N}_-]+/gu, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function useExistingItem(refKey) {
  if (!canChangeItems() || editingItem || itemReview) return;
  const source = refKey ? findItemByRef(refKey) : null;
  if (refKey && !source) {
    showToast("원본이 변경되었습니다. 추가 화면을 다시 열어 주세요.", "warning");
    return;
  }
  copySource=source;
  itemPhoto={pending:false,uploaded:false};
  tempImageData=source?.img||null;
  els.itemImageUrlInput.value="";
  els.itemNameInput.value=source?.name||"";
  els.itemUsageInput.value=source?.usage||"";
  els.itemQtyInput.value=1;
  if(source&&!els.itemAreaSelect.value&&!spaces.retired(source.location))
    setItemPosition(source.locationId,source.loc,source);
  document.getElementById("itemPhotoNote").hidden=!!source;
  document.getElementById("itemModalDescription").textContent=source?"추가할 수량과 위치를 확인해 주세요. 원본은 변경되지 않습니다.":"사진을 선택하고 이름과 보관 장소를 확인해 주세요.";
  renderProjectOptions(normalizeProject(source?.project));
  renderCategoryChecklist(new Set(source?.categories||[CATEGORY_NONE]));
  renderImagePreview(tempImageData);
  updateFormAccess();
}

function openItemModal(item = null, preset = {}) {
  if (!item && !canChangeItems()) {
    showDialog("로그인 필요", "일반 구성원 또는 관리자 계정으로 로그인해 주세요.", { alertOnly: true });
    return;
  }

  editingItem = item;
  itemReview = preset.review || null;
  copySource=null;
  const canCopy=canChangeItems()&&!item&&!itemReview;
  document.getElementById("copySource").hidden=!canCopy;
  if(canCopy)document.getElementById("existingItem").innerHTML='<option value="">새 물품 등록</option><optgroup label="기존 물품 복사 추가">'+
    getItems().map(i=>`<option value="${escapeAttr(i.refKey)}">${escapeHtml(i.name)} · ${escapeHtml(i.address)} (${i.qty}개)</option>`).join("")+'</optgroup>';
  document.getElementById("moveItemBtn").hidden=!item||!canChangeItems();
  els.saveItemBtn.textContent=item?"저장":"추가";
  itemPhoto = { pending: false, uploaded: false };
  tempImageData = item?.img || null;
  document.getElementById("itemPhotoNote").hidden = !!item;
  document.getElementById("itemPhotoUrl").hidden = !item;
  document.getElementById("itemModalDescription").textContent = itemReview
    ? "제안된 내용을 확인한 뒤 저장해 주세요. " + itemReview.summary
    : item ? "현재 위치: " + item.address : "사진을 선택하고 이름과 보관 장소를 확인해 주세요.";
  els.itemImageUrlInput.value = tempImageData && !String(tempImageData).startsWith("data:") ? tempImageData : "";
  els.itemModalTitle.textContent = item ? "물품 상세" : "새 물품 등록";
  els.deleteItemBtn.hidden = !item||!canEdit();
  document.getElementById("locateItem").hidden = !item || spaces.retired(item.location);

  populateLocationSelect();
  renderProjectOptions(normalizeProject(item?.project));
  renderCategoryChecklist(new Set(item ? item.categories : [CATEGORY_NONE]));

  els.itemNameInput.value = preset.name ?? item?.name ?? "";
  setItemPosition(preset.locationId ?? item?.locationId, preset.detail ?? item?.loc, item);
  els.itemQtyInput.value = preset.qty ?? item?.qty ?? 1;
  els.itemUsageInput.value = item?.usage || "";
  els.customCategoryInput.value = "";
  renderImagePreview(tempImageData);
  updateFormAccess();
  const initialFocus = canChangeItems() ? (item ? els.itemNameInput : canCopy?document.getElementById("existingItem"):els.imagePickBtn) : els.itemModal.querySelector("[data-close-modal]");
  openModal("itemModal", { initialFocus });
}

// Keep the 3D choices separate from database bucket IDs and old free-text labels.
const itemAreas = new Map();
const areaKey = spot => spot.scope+"/"+spot.stop;
const option = (key,label) => `<option value="${escapeAttr(key)}">${escapeHtml(label)}</option>`;
const selectedPlace = () => itemAreas.get(els.itemAreaSelect.value)?.places.get(els.itemLocationSelect.value);

function populateLocationSelect() {
  const area=els.itemAreaSelect.value, place=els.itemLocationSelect.value;
  const part=els.zoneTarget.value, text=els.itemDetailLocationInput.value;
  const locations=getAllLocationsFromData().filter(l=>!l.hidden&&!spaces.retired(l));
  const ids=new Set(locations.map(l=>l.id));
  itemAreas.clear();
  for(const t of spaces.targets()){
    if(!ids.has(t.id))continue;
    const id=areaKey(t);
    if(!itemAreas.has(id))itemAreas.set(id,{...spaces.roomInfo(t),places:new Map()});
    const places=itemAreas.get(id).places;
    const key=t.base||t.address;
    if(t.part)places.get(key).parts.set(t.part,t.address);
    else places.set(key,{...t,label:t.key?spaces.addressTitle(t,t.scope):t.address,parts:new Map()});
  }
  const manual=new Map();
  if(editingItem&&!ids.has(editingItem.locationId))locations.push(editingItem.location);
  for(const l of locations)manual.set(l.id,{id:l.id,label:locationOptionLabel(l),manual:true,parts:new Map()});
  const groups=new Map();
  for(const [key,{label,group}] of itemAreas){
    if(!groups.has(group))groups.set(group,[]);
    groups.get(group).push([key,label]);
  }
  const sortByName=(a,b)=>a.localeCompare(b,"ko",{numeric:true});
  const choices=[...groups].sort(([a],[b])=>sortByName(a,b)).map(([group,rooms])=>{
    rooms.sort(([,a],[,b])=>sortByName(a,b));
    return `<optgroup label="${escapeAttr(group)}">${rooms.map(([k,v])=>option(k,v)).join("")}</optgroup>`;
  });
  itemAreas.set("manual",{places:manual});
  els.itemAreaSelect.innerHTML=option("","공간 선택")+choices.join("")+
    option("manual","기타 장소 · 직접 입력");
  els.itemAreaSelect.value=itemAreas.has(area)?area:"";
  renderItemPlaces(place,part,text);
}

function renderItemPlaces(place="",part="",text=""){
  const area=itemAreas.get(els.itemAreaSelect.value);
  document.getElementById("itemAreaGroup").textContent=area?.group?"· "+area.group:"";
  const entries=[...area?.places||[]];
  entries.sort((a,b)=>Number(!a[1].parts.size)-Number(!b[1].parts.size)||a[1].label.localeCompare(b[1].label,"ko",{numeric:true}));
  els.itemLocationSelect.innerHTML=option("","보관 장소 선택")+entries.map(([k,v])=>option(k,v.label)).join("");
  els.itemLocationSelect.value=area?.places.has(place)?place:!place&&entries.length===1?entries[0][0]:"";
  renderItemZones(part,text);
}

function renderItemZones(part="",text=""){
  const place=selectedPlace(), parts=place?.parts;
  const choices=[...parts?.keys()||[]];
  choices.sort((a,b)=>a.localeCompare(b,"ko",{numeric:true}));
  els.zoneTarget.innerHTML=option("","구역 미지정")+choices.map(p=>option(p,p)).join("");
  els.zoneTarget.value=parts?.has(part)?part:"";
  els.itemDetailLocationInput.value=place?.manual?text:"";
  document.getElementById("itemZoneField").hidden=!choices.length;
  document.getElementById("itemCustomField").hidden=!place?.manual;
  document.getElementById("itemPlaceField").classList.toggle("full",!choices.length&&!place?.manual);
  updatePositionNote();
}

function setItemPosition(id,detail="",source=null){
  const spot=id&&spaces.resolve({location:getLocation(id),loc:detail,name:source?.name});
  const key=spot&&areaKey(spot);
  const place=key&&[...itemAreas.get(key)?.places||[]].find(([,p])=>
    p.key===spot.key&&p.side===spot.side);
  els.itemAreaSelect.value=place?key:id?"manual":"";
  renderItemPlaces(place?place[0]:id,spot?.part,detail);
}

function originalPosition(){
  if(!editingItem)return false;
  const place=selectedPlace(),spot=spaces.resolve(editingItem);
  return place&&!place.manual&&spot&&areaKey(spot)===els.itemAreaSelect.value&&place.key===spot.key&&
    place.side===spot.side&&(spot.part||"")===els.zoneTarget.value;
}

function updatePositionNote(){
  const note=document.getElementById("itemLocationNote");
  const previous=originalPosition()&&editingItem.loc;
  const place=selectedPlace();
  note.hidden=!previous||String(previous).replace(/(구역\s*\d+)\s*\([^()]*\)\s*$/,"$1")===(place.parts.get(els.zoneTarget.value)||place.address);
  note.textContent=note.hidden?"":"기존 위치 기록: "+previous;
}

function readItemPosition(){
  const place=selectedPlace();
  if(!place)return {};
  if(place.manual)return {locationId:place.id,detail:els.itemDetailLocationInput.value.trim()};
  if(originalPosition()){
    if(editingItem.place.key&&els.itemNameInput.value.trim()!==editingItem.name){
      return {locationId:place.id,detail:labBenches.address(labBenches.cabinetFor(editingItem))};
    }
    return {locationId:editingItem.locationId,detail:editingItem.loc};
  }
  const part=els.zoneTarget.value;
  return {locationId:place.id,detail:part?place.parts.get(part):place.address};
}

function renderProjectOptions(selectedProject) {
  selectedProject = normalizeProject(selectedProject);
  els.projectSegmented.innerHTML = PROJECTS.map((project) => `<label class="selectable-label ${project.id === selectedProject ? "is-selected" : ""}">
    <input class="visually-hidden-control" type="radio" name="projectRelation" value="${escapeAttr(project.id)}" ${project.id === selectedProject ? "checked" : ""} aria-label="과제 연관성 ${escapeAttr(project.label)}">
    <span>${icon(project.icon)}${escapeHtml(project.label)}</span>
  </label>`).join("");
  syncItemModalSelectors();
}

function renderCategoryChecklist(selectedSet = new Set()) {
  selectedSet.forEach((category) => customCategories.add(category));
  const selectedHidden = [...selectedSet].find((category) => isCategoryHidden(category)) || "";
  const categories = getActiveCategoryLabels({ includeZero: true, includeHiddenSelected: selectedHidden });
  els.categoryChecklist.innerHTML = categories.map((category) => `<label class="category-check selectable-label ${selectedSet.has(category) ? "is-selected" : ""} ${isCategoryHidden(category) ? "is-hidden" : ""}">
    <input class="visually-hidden-control" type="checkbox" value="${escapeAttr(category)}" ${selectedSet.has(category) ? "checked" : ""} aria-label="분류 ${escapeAttr(category)}">
    <span>${escapeHtml(category)}${isCategoryHidden(category) ? " · 숨김" : ""}</span>
  </label>`).join("");
  syncItemModalSelectors();
}

function getSelectedCategoriesFromModal() {
  let values = [...els.categoryChecklist.querySelectorAll("input[type='checkbox']:checked")]
    .map((input) => normalizeCategoryName(input.value))
    .filter(Boolean);
  values = [...new Set(values)];
  if (values.length > 1 && values.includes(CATEGORY_NONE)) values = values.filter((value) => value !== CATEGORY_NONE);
  return values.length ? values : [CATEGORY_NONE];
}

function handleProjectSegmentClick(event) {
  const label = event.target.closest(".segmented label");
  if (!label || !els.projectSegmented.contains(label)) return;
  const input = label.querySelector("input[type='radio']");
  if (!input) return;
  event.preventDefault();
  event.stopPropagation();
  if (!canChangeItems()) return;
  // 관리자 전환 직후 기존 disabled 상태가 남아 있어도 선택 가능하도록 즉시 복구합니다.
  input.disabled = false;
  input.checked = true;
  syncItemModalSelectors();
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function handleCategoryCheckClick(event) {
  const label = event.target.closest(".category-check");
  if (!label || !els.categoryChecklist.contains(label)) return;
  const input = label.querySelector("input[type='checkbox']");
  if (!input) return;
  event.preventDefault();
  event.stopPropagation();
  if (!canChangeItems()) return;
  // 관리자 전환 직후 기존 disabled 상태가 남아 있어도 선택 가능하도록 즉시 복구합니다.
  input.disabled = false;
  input.checked = !input.checked;
  applyCategorySelectionRule(input);
  syncItemModalSelectors();
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function handleCategoryToggle(event) {
  const input = event.target.closest("input[type='checkbox']");
  if (!input) return;
  applyCategorySelectionRule(input);
  syncItemModalSelectors();
}

function applyCategorySelectionRule(input) {
  if (input.value === CATEGORY_NONE && input.checked) {
    els.categoryChecklist.querySelectorAll("input[type='checkbox']").forEach((checkbox) => {
      if (checkbox.value !== CATEGORY_NONE) checkbox.checked = false;
    });
  } else if (input.checked) {
    const noneInput = [...els.categoryChecklist.querySelectorAll("input[type='checkbox']")].find((checkbox) => checkbox.value === CATEGORY_NONE);
    if (noneInput) noneInput.checked = false;
  }
}

function syncItemModalSelectors() {
  const editable = canChangeItems();
  if (els.projectSegmented) {
    els.projectSegmented.querySelectorAll("label").forEach((label) => {
      const input = label.querySelector("input[type='radio']");
      if (input) input.disabled = !editable;
      const selected = Boolean(input?.checked);
      label.classList.toggle("is-selected", selected);
      label.classList.toggle("is-disabled", !editable);
    });
  }
  if (els.categoryChecklist) {
    els.categoryChecklist.querySelectorAll(".category-check").forEach((label) => {
      const input = label.querySelector("input[type='checkbox']");
      if (input) input.disabled = !editable;
      const selected = Boolean(input?.checked);
      label.classList.toggle("is-selected", selected);
      label.classList.toggle("is-disabled", !editable);
    });
  }
}

function addCategoryFromInput() {
  if (!canEdit()) return;
  const value = normalizeCategoryName(els.customCategoryInput.value);
  if (!value) return;
  customCategories.add(value);
  const selected = new Set(getSelectedCategoriesFromModal());
  if (value !== CATEGORY_NONE) selected.delete(CATEGORY_NONE);
  selected.add(value);
  renderCategoryChecklist(selected);
  els.customCategoryInput.value = "";
}

function updateFormAccess() {
  const editable = canChangeItems();
  els.readOnlyBadge.textContent = canEdit() ? "관리자 편집 가능" : editable ? "일반 · 물품 편집" : currentUser ? "읽기 전용 · 게스트" : "읽기 전용 · 로그인 필요";
  els.saveItemBtn.disabled = !editable || itemPhoto.pending || activeOperations.has("save-item");
  els.deleteItemBtn.disabled = !canEdit();
  const controls = els.itemModal.querySelectorAll("input, textarea, select, button[data-qty-delta]");
  controls.forEach((control) => {
    if (control.id === "itemImageInput") return;
    const isClose = control.matches("[data-close-modal]");
    const isReadOnlyButton = control.classList.contains("compact-item");
    if (!isClose && !isReadOnlyButton) control.disabled = !editable;
  });
  els.itemModal.querySelectorAll(".selectable-label").forEach((label) => {
    label.classList.toggle("is-disabled", !editable);
  });
  syncItemModalSelectors();
  els.locationModal.querySelectorAll("input, textarea, select, button").forEach((control) => {
    const isClose = control.matches("[data-close-modal]");
    if (!isClose) control.disabled = !canEdit();
  });
}

function renderImagePreview(src) {
  if (src) {
    els.itemImagePreview.src = src;
    els.itemImagePreview.style.display = "block";
    els.itemImagePlaceholder.style.display = "none";
  } else {
    els.itemImagePreview.removeAttribute("src");
    els.itemImagePreview.style.display = "none";
    els.itemImagePlaceholder.style.display = "grid";
  }
}

function renderLocationImagePreview(src) {
  if (!els.locationImagePreview || !els.locationImagePlaceholder) return;
  if (src) {
    els.locationImagePreview.src = src;
    els.locationImagePreview.style.display = "block";
    els.locationImagePlaceholder.style.display = "none";
  } else {
    els.locationImagePreview.removeAttribute("src");
    els.locationImagePreview.style.display = "none";
    els.locationImagePlaceholder.style.display = "grid";
  }
}

async function handleImageSelect(event) {
  const file = event.target.files?.[0];
  if (!file || !canChangeItems()) return;
  const request = itemPhoto = { pending: true, uploaded: false };
  els.saveItemBtn.disabled = true;
  event.target.value = "";
  try {
    if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || !file.size || file.size > 15 * 1024 * 1024) {
      throw new Error("15MB 이하의 JPEG, PNG, WebP, HEIC 사진을 선택해 주세요.");
    }
    const image = await readImageFile(file, 720, 0.72);
    if (request !== itemPhoto || !canChangeItems()) return;
    tempImageData = image;
    request.uploaded = true;
    els.itemImageUrlInput.value = "";
    renderImagePreview(image);
  } catch (error) {
    if (request !== itemPhoto) return;
    if (!editingItem) {
      tempImageData = null;
      renderImagePreview(null);
    }
    showDialog("사진 처리 실패", error.message || "다른 사진을 선택해 주세요.", { alertOnly: true });
  } finally {
    if (request === itemPhoto) {
      request.pending = false;
      updateFormAccess();
    }
  }
}

async function handleLocationImageSelect(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    tempLocationImageData = await readImageFile(file, 960, 0.74);
    els.locationImageUrlInput.value = "";
    renderLocationImagePreview(tempLocationImageData);
  } catch (error) {
    showDialog("사진 처리 실패", error.message || "이미지를 읽지 못했습니다.", { alertOnly: true });
  } finally {
    event.target.value = "";
  }
}

function clearItemImage() {
  if (!canChangeItems()) return;
  itemPhoto = { pending: false, uploaded: false };
  updateFormAccess();
  tempImageData = null;
  els.itemImageUrlInput.value = "";
  renderImagePreview(null);
}

function clearLocationImage() {
  if (!canEdit()) return;
  tempLocationImageData = null;
  els.locationImageUrlInput.value = "";
  renderLocationImagePreview(null);
}

function handleItemImageUrlChange() {
  if (!editingItem || !canEdit() || itemPhoto.pending) return;
  const value = normalizedUrlValue(els.itemImageUrlInput.value);
  if (value) {
    tempImageData = value;
    renderImagePreview(value);
  } else if (tempImageData && !String(tempImageData).startsWith("data:")) {
    tempImageData = null;
    renderImagePreview(null);
  }
}

function handleLocationImageUrlChange() {
  if (!canEdit()) return;
  const value = normalizedUrlValue(els.locationImageUrlInput.value);
  if (value) {
    tempLocationImageData = value;
    renderLocationImagePreview(value);
  } else if (tempLocationImageData && !String(tempLocationImageData).startsWith("data:")) {
    tempLocationImageData = null;
    renderLocationImagePreview(null);
  }
}

function normalizedUrlValue(value) {
  const clean = String(value || "").trim();
  if (!clean) return "";
  if (clean.startsWith("data:image/")) return clean;
  try {
    const url = new URL(clean);
    if (["http:", "https:"].includes(url.protocol)) return url.href;
  } catch (_) {
    return "";
  }
  return "";
}

function preferredImageMime() {
  if (webpSupported !== null) return webpSupported ? "image/webp" : "image/jpeg";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    webpSupported = canvas.toDataURL("image/webp").startsWith("data:image/webp");
  } catch (_) {
    webpSupported = false;
  }
  return webpSupported ? "image/webp" : "image/jpeg";
}

function readImageFile(file, maxSize = 720, quality = 0.72) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("이미지 파일만 업로드할 수 있습니다."));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("이미지를 불러오지 못했습니다."));
    };
    image.onload = () => {
      try {
        let { width, height } = image;
        const scale = Math.min(1, maxSize / Math.max(width, height));
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { alpha: false });
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(image, 0, 0, width, height);

        const mime = preferredImageMime();
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          if (!blob) {
            reject(new Error("이미지 압축에 실패했습니다."));
            return;
          }
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("압축 이미지를 읽지 못했습니다."));
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(blob);
        }, mime, quality);
      } catch (error) {
        URL.revokeObjectURL(objectUrl);
        reject(error);
      }
    };
    image.src = objectUrl;
  });
}

function changeQty(delta) {
  if (!canChangeItems()) return;
  const current = Number(els.itemQtyInput.value) || 0;
  els.itemQtyInput.value = Math.max(0, current + delta);
  els.itemQtyInput.classList.remove("is-changing");
  requestAnimationFrame(() => els.itemQtyInput.classList.add("is-changing"));
  window.setTimeout(() => els.itemQtyInput.classList.remove("is-changing"), 140);
}

function itemUnchanged(item) {
  const latest = findItemByRef(item.refKey);
  return !!latest && ["updatedAt","qty","name","locationId","address","loc"].every(field=>latest[field]===item[field]);
}

async function saveItem() {
  if (activeOperations.has("save-item") || activeOperations.has("delete-item")) return;
  if(memberGrant&&!canChangeItems()&&!await recheckMember())return;
  if (!canChangeItems()) {
    showDialog("편집 권한 필요", "일반 구성원 또는 관리자 계정으로 로그인해 주세요.", { alertOnly: true });
    return;
  }

  if (itemPhoto.pending) return;
  if (!editingItem && !copySource && (!itemPhoto.uploaded || !/^data:image\/(?:jpeg|webp|png);base64,/.test(tempImageData))) {
    showDialog("사진 필요", "사진 업로드/선택으로 물품 사진을 직접 추가해 주세요.", { alertOnly: true });
    els.imagePickBtn.focus();
    return;
  }
  if (!inventoryLoaded || !settingsLoaded || (itemReview && currentUser.uid !== itemReview.uid) ||
      (editingItem && !itemUnchanged(editingItem)) || (copySource && !itemUnchanged(copySource))) {
    showDialog("다시 확인해 주세요", "계정 또는 재고 정보가 바뀌었습니다. 닫고 최신 정보를 확인해 주세요.", { alertOnly: true });
    return;
  }
  const name = els.itemNameInput.value.trim();
  if (!name) {
    showDialog("입력 필요", "물품 이름을 입력해주세요.", { alertOnly: true });
    els.itemNameInput.focus();
    return;
  }

  let categories = getSelectedCategoriesFromModal();
  if (!categories.length) categories = [CATEGORY_NONE];
  categories.forEach((category) => customCategories.add(category));

  const {locationId:targetLocation,detail} = readItemPosition();
  if (!targetLocation || detail==null || !getAllLocationsFromData().some(l=>l.id===targetLocation &&
    (!spaces.retired(l) || editingItem?.locationId===l.id))) {
    showDialog("보관 장소 필요", "목록에서 보관 장소를 선택해 주세요.", { alertOnly: true });
    return;
  }
  const now = new Date().toISOString();
  const itemId = editingItem?.id || newRecordKey();
  const targetPath = editingItem?.locationId === targetLocation ? editingItem.sourcePath : targetLocation;
  if (editingItem?.sourcePath !== targetPath && inventoryRaw[targetPath]?.[itemId]) {
    showDialog("이동할 수 없습니다", "같은 식별자의 물품이 이미 있습니다. 기존 물품을 확인해 주세요.", {alertOnly:true});
    return;
  }
  const wasEditing = Boolean(editingItem);
  const moved=wasEditing&&(editingItem.locationId!==targetLocation||editingItem.loc!==detail);
  const projectInput = els.projectSegmented.querySelector("input[name='projectRelation']:checked");
  const payload = {
    ...(editingItem ? inventoryRaw[editingItem.sourcePath][editingItem.id] : {}),
    name,
    qty: Math.max(0, Number(els.itemQtyInput.value) || 0),
    loc: detail,
    usage: els.itemUsageInput.value.trim(),
    locationId: targetLocation,
    project: normalizeProject(projectInput?.value),
    categories,
    cat: categories[0],
    img: tempImageData || normalizedUrlValue(els.itemImageUrlInput.value) || null,
    updatedAt: now,
    updatedBy: currentUser?.email || ""
  };
  if (editingItem) {
    if ("detailLocation" in payload) payload.detailLocation=detail;
    if ("image" in payload) payload.image=payload.img;
  }
  if (editingItem?.createdAt) payload.createdAt = editingItem.createdAt;
  else payload.createdAt = now;

  const restoreSaveButton = beginOperation("save-item", els.saveItemBtn, "물품 저장 중...");
  let savedRef=targetPath+"/"+itemId;
  try {
    if(canEdit()){
      const updates = { ["inventory/"+savedRef]: payload };
      if (editingItem && editingItem.sourcePath !== targetPath) {
        updates["inventory/"+editingItem.refKey] = null;
      }
      await dbUpdate(updates);
    }else{
      const {name,qty,locationId,loc,usage,project,categories,img}=payload;
      const item={name,qty,locationId,loc,usage,project,categories};
      if(!editingItem||img!==editingItem.img)item.img=img;
      const result=await memberRequest(currentUser,{action:"save",source:editingItem?.refKey||null,
        version:String(editingItem?.updatedAt||""),item});
      savedRef=result.ref;
    }
    markRecentItem(savedRef);
    if (findItemByRef(savedRef)) renderItems();
    closeModal("itemModal");
    showToast(`「${name}」 물품을 ${moved ? "이동" : wasEditing ? "수정" : "추가"}했습니다.`, "success");
  } catch (error) {
    if(memberGrant){
      if(error.status===403||error.status===401){await lockMember();return}
      showDialog("저장 실패",memberMessages[error.reason]||memberMessages.unavailable,{alertOnly:true});
      return;
    }
    showDialog("저장 실패", friendlyFirebaseError(error, "물품을 저장하지 못했습니다. 입력 내용은 그대로 유지됩니다."), { alertOnly: true });
    return;
  } finally {
    restoreSaveButton();
  }
  if ((moved || !wasEditing) && (state.view==="map" || state.view==="admin")) {
    spaces.openLocation(getLocation(targetLocation),detail,savedRef);
  }
}

async function deleteItem() {
  if (!editingItem) return;
  if (activeOperations.has("delete-item") || activeOperations.has("save-item")) return;
  if (!canEdit()) {
    showDialog("관리자 권한 필요", "삭제하려면 관리자 Google 계정으로 로그인해주세요.", { alertOnly: true });
    return;
  }
  const item=editingItem;
  const ok = await showDialog("보관함으로 이동", `「${item.name}」 재고를 목록에서 지울까요? 관리자 → 보관함에서 원래 위치로 복원할 수 있습니다.`);
  if (!ok) return;
  if(!canEdit() || !inventoryLoaded || item!==editingItem || !itemUnchanged(item)){
    showDialog("다시 확인해 주세요","물품 정보가 바뀌었습니다. 다시 열어 주세요.",{alertOnly:true});
    return;
  }
  const itemName = editingItem.name;
  const itemPath = `inventory/${editingItem.sourcePath}/${editingItem.id}`;
  const restore = beginOperation("delete-item", els.deleteItemBtn, "삭제 중...");
  try {
    const raw=inventoryRaw[item.sourcePath][item.id];
    await dbUpdate({[itemPath]:null,["archive/"+newRecordKey()]:{
      raw,sourcePath:item.sourcePath,id:item.id,address:item.address,archivedAt:Date.now()
    }});
    closeModal("itemModal");
    showToast(`「${itemName}」 물품을 보관함으로 옮겼습니다.`, "success");
  } catch (error) {
    console.error("물품 삭제 실패", error);
    showDialog("삭제 실패", friendlyFirebaseError(error, "물품을 삭제하지 못했습니다."), { alertOnly: true });
  } finally {
    restore();
  }
}

function newRecordKey(){
  return crypto.randomUUID();
}

function watchArchive(){
  if(!canEdit())return;
  fb.onValue(fb.ref(db,"archive"),snapshot=>{
    archiveRaw=snapshot.val()||{};
    archiveLoaded=true;
    renderArchive();
  },()=>{
    archiveRaw={};
    archiveLoaded=false;
    renderArchive();
    showToast("보관함을 열 수 없습니다. Firebase 규칙을 확인하세요.","warning");
  });
}

function renderArchive(){
  if(!canEdit())return;
  const rows=Object.entries(archiveRaw).filter(([,entry])=>entry?.raw)
    .sort(([,a],[,b])=>b.archivedAt-a.archivedAt)
    .map(([key,entry])=>archiveRow(entry.raw.name||"이름 없음",
      `물품 · ${Number(entry.raw.qty)||0}개 · ${entry.address||""}`,"restore-item",key));
  for(const loc of getAdminLocations().filter(l=>l.hidden)){
    rows.push(archiveRow(loc.label,"공간","restore-location",loc.id));
  }
  rows.push(...spaces.archivedLayouts());
  document.getElementById("archiveCount").textContent="보관함 · "+rows.length;
  document.getElementById("archiveRows").innerHTML=
    (!archiveLoaded?"<p>보관 물품을 불러오지 못했거나 연결 중입니다.</p>":"")+
    (rows.join("")||(archiveLoaded?"<p>보관한 물품이나 배치가 없습니다.</p>":""));
}

function archiveRow(name,note,action,key){
  return `<div class="archive-row"><div><strong>${escapeHtml(name)}</strong><small>${escapeHtml(note)}</small></div>
    <button type="button" class="btn small" data-${action}="${escapeAttr(key)}">복원</button></div>`;
}

async function restoreItem(key,button){
  const entry=archiveRaw[key],operation="restore:"+key;
  if(!canEdit()||!entry?.raw||!inventoryLoaded||!settingsLoaded||activeOperations.has(operation))return;
  const {raw,sourcePath,id}=entry;
  const valid=k=>typeof k==="string"&&k.length>0&&!/[.#$\[\]\/\u0000-\u001f\u007f]/.test(k);
  if(![key,sourcePath,id].every(valid)||inventoryRaw[sourcePath]?.[id]){
    showDialog("복원 불가","원래 주소에 다른 기록이 있거나 주소를 확인할 수 없습니다. 보관함에 그대로 둡니다.",{alertOnly:true});
    return;
  }
  if(getHiddenLocationIds().has(normalizeLocationId(raw.locationId||sourcePath))){
    showDialog("공간 복원 필요","보관함에서 원래 공간을 먼저 복원해 주세요.",{alertOnly:true});
    return;
  }
  const done=beginOperation(operation,button,"복원 중…");
  try{
    await dbUpdate({["inventory/"+sourcePath+"/"+id]:raw,["archive/"+key]:null});
    showToast("원래 위치로 복원했습니다.","success");
  }catch(error){
    showDialog("복원 실패",friendlyFirebaseError(error,"물품을 복원하지 못했습니다."),{alertOnly:true});
  }finally{done()}
}

function topModal() {
  return modalStack[modalStack.length - 1] || null;
}

function modalFocusable(modal) {
  if (!modal) return [];
  return [...modal.querySelectorAll("button:not([disabled]):not([hidden]), input:not([disabled]):not([type='hidden']), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex='-1'])")]
    .filter((node) => !node.closest("[hidden]") && node.getClientRects().length > 0);
}

function openModal(id, options = {}) {
  const modal = document.getElementById(id);
  if (!modal) return;
  const existingTimer = modalCloseTimers.get(modal);
  if (existingTimer) {
    clearTimeout(existingTimer);
    modalCloseTimers.delete(modal);
  }
  const previous = topModal();
  if (previous && previous !== modal) {
    previous.classList.add("is-underlay");
    previous.setAttribute("aria-hidden", "true");
    previous.inert = true;
  }
  const existingIndex = modalStack.indexOf(modal);
  if (existingIndex !== -1) modalStack.splice(existingIndex, 1);
  modalStack.push(modal);
  modalTriggers.set(modal, document.activeElement instanceof HTMLElement ? document.activeElement : null);
  modal.classList.remove("closing", "is-underlay");
  modal.inert = false;
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
  window.setTimeout(() => {
    const target = options.initialFocus || modalFocusable(modal)[0] || modal.querySelector(".modal-card");
    target?.focus({ preventScroll: true });
  }, 40);
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (!modal || !modal.classList.contains("open") || topModal() !== modal) return;
  if (id === "assistantModal") inventoryAssistant.clear();
  if (id === "itemModal") itemPhoto = { pending: false, uploaded: false };
  modal.classList.remove("open");
  modal.classList.add("closing");
  modal.setAttribute("aria-hidden", "true");
  modal.inert = true;
  const stackIndex = modalStack.indexOf(modal);
  if (stackIndex !== -1) modalStack.splice(stackIndex, 1);
  const next = topModal();
  if (next) {
    next.classList.remove("is-underlay");
    next.setAttribute("aria-hidden", "false");
    next.inert = false;
  } else {
    document.body.classList.remove("modal-open");
  }
  const closeDelay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 180;
  const timer = window.setTimeout(() => {
    modalCloseTimers.delete(modal);
    modal.classList.remove("closing");

    if (id === "itemModal") {
      editingItem = null;
      tempImageData = null;
      itemReview = null;
    }
    if (id === "locationModal") {
      editingLocationId = null;
      tempLocationImageData = null;
    }

    const trigger = modalTriggers.get(modal);
    modalTriggers.delete(modal);
    if (topModal() !== next) return;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else if (next) (modalFocusable(next)[0] || next.querySelector(".modal-card"))?.focus({ preventScroll: true });
  }, closeDelay);
  modalCloseTimers.set(modal, timer);
}

function showDialog(title, message, options = {}) {
  els.dialogTitle.textContent = title;
  els.dialogMessage.textContent = message;
  els.dialogCancelBtn.hidden = Boolean(options.alertOnly);
  els.dialogModal.querySelector("[role]")?.setAttribute("role", options.alertOnly ? "alertdialog" : "dialog");
  openModal("dialogModal", { initialFocus: options.alertOnly ? els.dialogOkBtn : els.dialogCancelBtn });
  return new Promise((resolve) => {
    dialogResolver = resolve;
  });
}

function trapModalFocus(event, modal) {
  const focusable = modalFocusable(modal);
  if (!focusable.length) {
    event.preventDefault();
    modal.querySelector(".modal-card")?.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
}

function closeDialog(result) {
  closeModal("dialogModal");
  if (dialogResolver) {
    dialogResolver(result);
    dialogResolver = null;
  }
}

function updateConnectionUI() {
  let status = "loading";
  let message = "물품 불러오는 중";
  if (firebaseError && (!firebaseReady || !inventoryLoaded || !settingsLoaded)) {
    status = "error";
    message = "물품 연결 실패";
  } else if (realtimeConnected === false && firebaseReady) {
    status = "offline";
    message = "물품 재연결 중";
  } else if (inventoryLoaded && settingsLoaded) {
    status = "connected";
    message = "실시간 연결됨";
  }
  els.connectionStatus.dataset.state = status;
  els.connectionStatusText.textContent = message + "  ·  " + (canEdit() ? "관리자" : memberGrant ? "일반 구성원" : "읽기 전용");
  document.body.dataset.connectionState = status;
}

function friendlyFirebaseError(error, fallback) {
  const code = String(error?.code || "").toLowerCase();
  if (["auth/invalid-credential", "auth/invalid-login-credentials", "auth/invalid-email", "auth/user-not-found", "auth/wrong-password", "auth/user-disabled"].includes(code)) {
    return "아이디 또는 비밀번호가 올바르지 않습니다.";
  }
  if (code === "auth/too-many-requests") return "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  if (code === "auth/unauthorized-domain") {
    return `Google 로그인을 사용하려면 Firebase 인증 설정의 허용 도메인에 ${location.hostname} 주소를 추가해 주세요.`;
  }
  if (code === "auth/popup-blocked") return "로그인 창이 차단되었습니다. 브라우저에서 팝업을 허용한 뒤 다시 시도해 주세요.";
  if (code.includes("permission-denied") || code.includes("auth/unauthorized")) {
    return `${fallback} 현재 계정에 필요한 권한이 없습니다.`;
  }
  if (code.includes("network") || code.includes("unavailable") || realtimeConnected === false) {
    return `${fallback} 네트워크 연결을 확인한 뒤 다시 시도해주세요.`;
  }
  return fallback;
}

function showToast(message, type = "info", duration = 4200) {
  if (!els.toastRegion || !message) return;
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.innerHTML = `<span class="toast-mark" aria-hidden="true">${type === "success" ? "✓" : type === "error" ? "!" : "i"}</span><span>${escapeHtml(message)}</span><button type="button" aria-label="알림 닫기">×</button>`;
  const remove = () => {
    if (!toast.isConnected) return;
    toast.classList.remove("show");
    window.setTimeout(() => toast.remove(), window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 140);
  };
  toast.querySelector("button").addEventListener("click", remove);
  els.toastRegion.append(toast);
  requestAnimationFrame(() => toast.classList.add("show"));
  window.setTimeout(remove, duration);
}

function markRecentItem(refKey) {
  recentItemRef = refKey;
  recentItemNeedsFocus = true;
  clearTimeout(recentItemTimer);
  recentItemTimer = window.setTimeout(() => {
    recentItemRef = "";
    recentItemNeedsFocus = false;
    document.querySelectorAll(".item-card.is-recent").forEach((card) => card.classList.remove("is-recent"));
  }, 2400);
}

function handleDynamicImageError(event) {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  if (image.id === "itemImagePreview") {
    tempImageData = null;
    renderImagePreview(null);
    return;
  }
  if (image.id === "locationImagePreview") {
    tempLocationImageData = null;
    renderLocationImagePreview(null);
    return;
  }
  if (!image.hasAttribute("data-image-fallback") || image.dataset.fallbackApplied === "true") return;
  image.dataset.fallbackApplied = "true";
  const label = image.dataset.fallbackLabel || "이미지 없음";
  const fallback = document.createElement(image.closest(".card-media") ? "div" : "span");
  fallback.className = image.closest(".card-media") ? "card-placeholder image-fallback" : `image-fallback ${image.className || ""}`;
  fallback.textContent = label;
  image.replaceWith(fallback);
}

function cssEscape(value) {
  if (window.CSS?.escape) return window.CSS.escape(String(value));
  return String(value).replace(/["\\]/g, "\\$&");
}

function findItemByRef(refKey) {
  return getItems().find((item) => item.refKey === refKey);
}

function countBy(items, key) {
  const map = new Map();
  items.forEach((item) => map.set(item[key], (map.get(item[key]) || 0) + 1));
  return map;
}

function firstChar(value) {
  return String(value || "?").trim().charAt(0).toUpperCase() || "?";
}

function initials(value) {
  const clean = String(value || "G").trim();
  if (clean.includes("@")) return clean.charAt(0).toUpperCase();
  return clean.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "G";
}

function placeholderGradient(value) {
  const gradients = [
    "linear-gradient(135deg, #0ea5e9, #2563eb)",
    "linear-gradient(135deg, #10b981, #047857)",
    "linear-gradient(135deg, #8b5cf6, #6d28d9)",
    "linear-gradient(135deg, #f59e0b, #b45309)",
    "linear-gradient(135deg, #ec4899, #be185d)",
    "linear-gradient(135deg, #64748b, #334155)"
  ];
  let hash = 0;
  String(value || "").split("").forEach((char) => { hash = char.charCodeAt(0) + ((hash << 5) - hash); });
  return gradients[Math.abs(hash) % gradients.length];
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;"
  })[char]);
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

function escapeCssUrl(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "");
}

function icon(name) {
  return SVG[name] || walkIcons[name] || SVG.box;
}

init();
