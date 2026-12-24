const APP_CONFIG=window.APP_CONFIG||{},IS_PREVIEW=APP_CONFIG.IS_PREVIEW===!0;(function(){if(!IS_PREVIEW)try{window.top!==window.self&&(window.top.location.href=window.self.location.href)}catch{document.documentElement.innerHTML='<p style="padding:2rem;font-family:sans-serif">Aplikasi tidak boleh ditampilkan di dalam frame.</p>'}})();const GAS_API_URL=APP_CONFIG.GAS_API_URL||"",OWNER_WHATSAPP=APP_CONFIG.OWNER_WHATSAPP||"6281234567890",DEFAULT_GOOGLE_OAUTH_CLIENT_ID=APP_CONFIG.GOOGLE_OAUTH_CLIENT_ID||"GANTI_DENGAN_CLIENT_ID_ANDA.apps.googleusercontent.com",ClientGoogleOAuth={accessToken:null,tokenExpiresAt:0,connectedEmail:"",ARCHIVE_CATEGORIES:["Akta Kelahiran","Kartu Keluarga (KK)","Ijazah TK / PAUD","Pas Foto Resmi","KIP / PKH / KKS","Surat Pindah / Mutasi"],getClientId(){const a=MockStore.centralDB?.ownerConfig?.googleOauthClientId;return a&&!a.includes("GANTI_DENGAN")?a.trim():DEFAULT_GOOGLE_OAUTH_CLIENT_ID},isConfigured(){const a=this.getClientId();return!!(a&&a.endsWith(".apps.googleusercontent.com")&&!a.includes("GANTI_DENGAN"))},hasValidToken(){return!!(this.accessToken&&Date.now()<this.tokenExpiresAt-3e4)},updateTopbarIndicator(){const a=document.getElementById("client-oauth-status-btn"),t=document.getElementById("client-oauth-status-label");if(!a||!t)return;if(!(App.state.session&&App.state.session.role!=="SaaS Super Admin")){a.classList.add("hidden");return}a.classList.remove("hidden"),this.hasValidToken()?(a.className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold transition",t.textContent="Drive Client Terhubung"):(a.className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-800 text-[11px] font-extrabold transition",t.textContent="Hubungkan Drive Client")},requestAccessToken(a="",t="consent"){return new Promise((e,s)=>{const n=this.getClientId();if(!this.isConfigured()){s(new Error("Google OAuth 2.0 Client ID belum dikonfigurasi oleh Owner."));return}if(typeof google>"u"||!google.accounts||!google.accounts.oauth2){s(new Error("Library Google Identity Services belum termuat. Periksa koneksi internet Anda."));return}google.accounts.oauth2.initTokenClient({client_id:n,scope:"https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/userinfo.email",hint:a||void 0,callback:async i=>{if(i&&i.error){s(new Error("Otorisasi Google dibatalkan atau gagal: "+i.error));return}this.accessToken=i.access_token,this.tokenExpiresAt=Date.now()+(Number(i.expires_in)||3500)*1e3;try{const l=await fetch("https://www.googleapis.com/oauth2/v3/userinfo",{headers:{Authorization:"Bearer "+this.accessToken}});if(l.ok){const c=await l.json();this.connectedEmail=String(c.email||"").toLowerCase()}}catch{}this.updateTopbarIndicator(),e({accessToken:this.accessToken,email:this.connectedEmail})}}).requestAccessToken({prompt:t})})},async connectClientGoogleAccount(a=!0){try{const t=App.state.session?.username||"",e=await this.requestAccessToken(t,a?"consent":"");App.toast(`Akun Google Client (${e.email||"Terverifikasi"}) terhubung langsung ke Drive & Sheets!`,"success"),App.state.session&&App.state.session.role!=="SaaS Super Admin"&&(await this.ensureClientStorageProvisioned(),await this.syncStateToClientSpreadsheet())}catch(t){App.toast(t.message,"error")}},async findOrCreateDriveFolder(a,t=null){const e=String(a||"").replace(/[\/\\:*?"<>|]/g,"-").trim().slice(0,120)||"TANPA-NAMA";let s=`name = '${e.replace(/\\/g,"\\\\").replace(/'/g,"\\'")}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;if(t){if(!/^[A-Za-z0-9_-]+$/.test(String(t)))throw new Error("ID folder induk tidak valid.");s+=` and '${t}' in parents`}const n=await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(s)}&fields=files(id,name,webViewLink)`,{headers:{Authorization:"Bearer "+this.accessToken}});if(!n.ok)throw new Error("Gagal mencari folder di Google Drive Client.");const r=await n.json();if(r.files&&r.files.length>0)return r.files[0];const i={name:e,mimeType:"application/vnd.google-apps.folder"};t&&(i.parents=[t]);const l=await fetch("https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",{method:"POST",headers:{Authorization:"Bearer "+this.accessToken,"Content-Type":"application/json"},body:JSON.stringify(i)});if(!l.ok)throw new Error("Gagal membuat folder di Google Drive Client.");return await l.json()},async createClientOwnedDatabaseBundle(a,t){const e=`CLIENT_${a.toUpperCase()}_${t.toUpperCase()}`,s=await this.findOrCreateDriveFolder(e,null),n=await this.findOrCreateDriveFolder("ARSIP_DIGITAL_SISWA",s.id),r=`${a} - ${t.toUpperCase()}`,i=await fetch("https://sheets.googleapis.com/v4/spreadsheets",{method:"POST",headers:{Authorization:"Bearer "+this.accessToken,"Content-Type":"application/json"},body:JSON.stringify({properties:{title:r},sheets:[{properties:{title:"school_profile"}},{properties:{title:"students"}},{properties:{title:"student_grades"}},{properties:{title:"achievements"}},{properties:{title:"transfers"}},{properties:{title:"graduations_alumni"}},{properties:{title:"tenant_realtime_state"}}]})});if(!i.ok)throw new Error("Gagal membuat Google Spreadsheet di akun Google Client.");const l=await i.json(),c=l.spreadsheetId,o=l.spreadsheetUrl||`https://docs.google.com/spreadsheets/d/${c}`,m=((await(await fetch(`https://www.googleapis.com/drive/v3/files/${c}?fields=parents`,{headers:{Authorization:"Bearer "+this.accessToken}})).json()).parents||[]).join(",");if(!(await fetch(`https://www.googleapis.com/drive/v3/files/${c}?addParents=${s.id}&removeParents=${m}`,{method:"PATCH",headers:{Authorization:"Bearer "+this.accessToken}})).ok)throw new Error("Gagal memindahkan Spreadsheet ke folder sekolah di Google Drive.");return{spreadsheetId:c,spreadsheetUrl:o,driveFolderId:n.id,driveFolderUrl:n.webViewLink||`https://drive.google.com/drive/folders/${n.id}`}},async ensureClientStorageProvisioned(){if(!this.hasValidToken()||!App.state.session)return null;const a=App.getActiveTenantMeta(),t=App.getActiveTenantDB();if(!a||!t)return null;if(a.spreadsheetId&&a.driveFolderId&&!String(a.spreadsheetId).startsWith("client-"))return a;const e=await this.createClientOwnedDatabaseBundle(a.dbCode||App.state.session.dbCode||"db_client",t.profile.schoolName||a.schoolName||"SEKOLAH");return a.spreadsheetId=e.spreadsheetId,a.spreadsheetUrl=e.spreadsheetUrl,a.driveFolderId=e.driveFolderId,a.driveFolderUrl=e.driveFolderUrl,App.persistSaaSState(),a},async syncStateToClientSpreadsheet(){if(!this.hasValidToken()||!App.state.session||App.state.session.role==="SaaS Super Admin")return!1;const a=await this.ensureClientStorageProvisioned(),t=App.getActiveTenantDB();if(!a||!a.spreadsheetId||!t)return!1;const e=new Date().toISOString(),s=JSON.stringify(Security.stripSensitiveState(t)),n=4e4,r=[["tenant_id","updated_at","state_chunk","chunk_index"]];for(let d=0,m=0;d<s.length;d+=n,m++)r.push([App.state.session.tenantId,e,"v2|"+s.slice(d,d+n),m]);const i=t.profile||{},l=[["tenant_id","school_name","npsn","address","headmaster_name","headmaster_nip","email"],[App.state.session.tenantId,i.schoolName||"",i.schoolNPSN||"",i.address||"",i.headmasterName||"",i.headmasterNIP||"",i.email||""]],c=[["student_id","nis","nisn","nik","full_name","gender","birth_place","birth_date","classroom","father_name","mother_name","address","status","updated_at"]];if((t.students||[]).forEach(d=>{c.push([d.studentId||"",d.nis||"",d.nisn||"",d.nik||"-",d.fullName||"",d.gender||"",d.birthPlace||"",d.birthDate||"",d.classroom||"",d.family?.fatherName||"-",d.family?.motherName||"-",d.address||"-",d.status||"AKTIF",e])}),!(await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${a.spreadsheetId}/values:batchClear`,{method:"POST",headers:{Authorization:"Bearer "+this.accessToken,"Content-Type":"application/json"},body:JSON.stringify({ranges:["school_profile!A:Z","students!A:Z","tenant_realtime_state!A:D"]})})).ok)throw new Error("Gagal membersihkan lembar sinkronisasi Google Sheets.");if(!(await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${a.spreadsheetId}/values:batchUpdate`,{method:"POST",headers:{Authorization:"Bearer "+this.accessToken,"Content-Type":"application/json"},body:JSON.stringify({valueInputOption:"RAW",data:[{range:"school_profile!A1",values:l},{range:"students!A1",values:c},{range:"tenant_realtime_state!A1",values:r}]})})).ok)throw new Error("Gagal menulis data ke Google Sheets sekolah.");return!0},async loadStateFromClientSpreadsheet(){if(!this.hasValidToken()||!App.state.session||App.state.session.role==="SaaS Super Admin")return null;const a=App.getActiveTenantMeta();if(!a||!a.spreadsheetId||String(a.spreadsheetId).startsWith("client-"))return null;const t=await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${a.spreadsheetId}/values/tenant_realtime_state!A2:D5000`,{headers:{Authorization:"Bearer "+this.accessToken}});if(!t.ok)return null;const s=(await t.json()).values||[];if(s.length===0)return null;const n=s.slice().sort((r,i)=>Number(r[3])-Number(i[3])).map(r=>String(r[2]||"").replace(/^v2\|/,"")).join("");if(!n)return null;try{return JSON.parse(n)}catch{throw new Error("Data di Google Sheets sekolah rusak/terpotong.")}},async uploadFileToClientDrive(a,t,e){if(!this.hasValidToken())return null;const s=await this.ensureClientStorageProvisioned();if(!s||!s.driveFolderId)return null;const n=String(a.nisn||a.nis||"TANPA-NISN").trim(),r=String(a.fullName||"SISWA").trim(),i=String(a.classroom||"UMUM").trim().toUpperCase(),l=`${n}_${r}_${i}`,c=await this.findOrCreateDriveFolder(l,s.driveFolderId),o=await this.findOrCreateDriveFolder(t,c.id),p={name:e.name,parents:[o.id]},d=new FormData;d.append("metadata",new Blob([JSON.stringify(p)],{type:"application/json"})),d.append("file",e);const m=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",{method:"POST",headers:{Authorization:"Bearer "+this.accessToken},body:d});if(!m.ok)throw new Error("Gagal mengunggah berkas ke Google Drive sekolah.");const u=await m.json();return{fileUrl:u.webViewLink||`https://drive.google.com/file/d/${u.id}/view`,drivePath:`/ARSIP_DIGITAL_SISWA/${l}/${t}/`}}},Security={escapeHtml(a){return a==null?"":String(a).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#039;")},sanitizeInput(a){return typeof a!="string"?a:a.replace(/<[^>]*>?/gm,"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,"").trim()},jsArg(a){return this.escapeHtml(JSON.stringify(String(a??"")))},safeImgSrc(a){const t=String(a||"").trim();return/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+\/=]+$/.test(t)?this.escapeHtml(t):/^https:\/\/[^\s"'<>]+$/.test(t)?this.escapeHtml(t):""},safeDocSrc(a){const t=String(a||"").trim();return/^data:(application\/pdf|image\/(png|jpe?g));base64,[A-Za-z0-9+\/=]+$/.test(t)?this.escapeHtml(t):""},safeExternalUrl(a){try{const t=new URL(String(a||""));if(t.protocol==="https:"&&/(^|\.)(google\.com|googleusercontent\.com)$/.test(t.hostname))return this.escapeHtml(t.href)}catch{}return""},validatePassword(a){const t=String(a||"");return t.length<8?"Kata sandi minimal 8 karakter.":t.length>128?"Kata sandi terlalu panjang (maks 128 karakter).":!/[A-Za-z]/.test(t)||!/\d/.test(t)?"Kata sandi harus mengandung huruf dan angka.":""},decodeTokenPayload(a){try{const e=String(a||"").split(".")[0].replace(/-/g,"+").replace(/_/g,"/"),s=decodeURIComponent(escape(atob(e+"=".repeat((4-e.length%4)%4))));return JSON.parse(s)}catch{return null}},stripSensitiveState(a){const t={password:1,passwordHash:1,_cachedPwd:1,_verifiedSessionToken:1,sessionToken:1},e=(n,r)=>{if(r>12||n===null||typeof n!="object")return n;if(Array.isArray(n))return n.map(l=>e(l,r+1));const i={};return Object.keys(n).forEach(l=>{t[l]||l==="dataUrl"&&typeof n[l]=="string"&&n[l].indexOf("data:")===0||(i[l]=e(n[l],r+1))}),i},s=e(a,0)||{};return s.users=[],s},validateTenantOwnership(a,t){return a?a.role==="SaaS Super Admin"?!0:String(a.tenantId)===String(t):!1},normalizeWhatsappNumber(a){let t=String(a||"").replace(/\D/g,"");return t.startsWith("0")&&(t="62"+t.slice(1)),t&&!t.startsWith("62")&&(t="62"+t),t}},RBAC_MATRIX={"SaaS Super Admin":["dashboard","tenants","settings"],"Tenant Admin":["dashboard","students","buku-induk","academic","grades-achievements","transfers","graduations","archives","reports","master","settings"],"Kepala Sekolah":["dashboard","students","buku-induk","academic","grades-achievements","transfers","graduations","archives","reports"],"Operator/Tata Usaha":["dashboard","students","buku-induk","academic","grades-achievements","transfers","graduations","archives","reports","master"],"Wali Kelas":["dashboard","students","buku-induk","academic","grades-achievements","archives"],Guru:["dashboard","students","grades-achievements"]},MENU_DEFINITIONS=[{id:"dashboard",label:"Dashboard",icon:"layout-dashboard"},{id:"tenants",label:"Pemetaan DB & Lisensi Klien",icon:"server",badgeKey:"newTenantsNotif"},{id:"students",label:"Peserta Didik",icon:"users"},{id:"buku-induk",label:"Buku Induk",icon:"book-open"},{id:"academic",label:"Rombel & Kenaikan Kelas",icon:"trending-up"},{id:"grades-achievements",label:"Nilai & Prestasi",icon:"award"},{id:"transfers",label:"Mutasi Siswa",icon:"arrow-left-right",badgeKey:"pendingTransfers"},{id:"graduations",label:"Kelulusan & Alumni",icon:"graduation-cap",badgeKey:"graduationCandidates"},{id:"archives",label:"Arsip Digital",icon:"folder-open"},{id:"reports",label:"Laporan & Ekspor",icon:"file-spreadsheet"},{id:"master",label:"Master & Tahun Ajaran",icon:"calendar-cog"},{id:"settings",label:"Pengaturan & Logo",icon:"settings"}],MockStore={centralDB:{ownerConfig:{ownerName:"Owner SaaS Buku Induk",platformName:"BUKU INDUK",platformLogoDataUrl:"",ownerWhatsapp:"6281234567890",googleOauthClientId:"",ownerUsername:"superadmin",ownerPassword:"edudigital"},tenants:{"TNT-SDN01-MERDEKA":{tenantId:"TNT-SDN01-MERDEKA",dbCode:"db_client_001",tenantName:"SDN 01 Merdeka Nusantara",schoolName:"SD NEGERI 01 MERDEKA NUSANTARA",schoolNPSN:"20260101",email:"tatausaha@sdn01merdeka.sch.id",whatsapp:"6281288001122",adminName:"Rizky Pratama, S.Kom",tenantStatus:"ACTIVE",tenantPlan:"LIFETIME",paymentStatus:"LUNAS",paymentNotes:"Transfer BCA Rp 1.500.000 \u2014 Paket Lifetime Sekolah",ownerWhatsappRef:"6281234567890",isNewRegistration:!1,driveFolderUrl:"https://drive.google.com/drive/folders/client-sdn01-auto",spreadsheetUrl:"https://docs.google.com/spreadsheets/d/client-sdn01-auto"},"TNT-SDN02-HARAPAN":{tenantId:"TNT-SDN02-HARAPAN",dbCode:"db_client_002",tenantName:"SDN 02 Harapan Bangsa",schoolName:"SD NEGERI 02 HARAPAN BANGSA",schoolNPSN:"20260202",email:"info@sdn02harapan.sch.id",whatsapp:"6281399002233",adminName:"Hj. Siti Aminah, S.Pd., M.M.",tenantStatus:"ACTIVE",tenantPlan:"LIFETIME",paymentStatus:"LUNAS",paymentNotes:"Transfer Mandiri \u2014 Paket Lifetime",ownerWhatsappRef:"6281234567890",isNewRegistration:!1,driveFolderUrl:"https://drive.google.com/drive/folders/client-sdn02-auto",spreadsheetUrl:"https://docs.google.com/spreadsheets/d/client-sdn02-auto"},"TNT-SDIT03-ALAZHAR":{tenantId:"TNT-SDIT03-ALAZHAR",dbCode:"db_client_003",tenantName:"SDIT 03 Cendekia Nusantara",schoolName:"SD ISLAM TERPADU 03 CENDEKIA NUSANTARA",schoolNPSN:"20260303",email:"admin@sdit03cendekia.sch.id",whatsapp:"6285711223344",adminName:"Ustadz Fauzan Hakim, S.Pd.I",tenantStatus:"PENDING_VERIFICATION",tenantPlan:"LIFETIME",paymentStatus:"MENUNGGU KONFIRMASI OWNER",paymentNotes:"Pendaftar Baru \u2014 Menunggu Konfirmasi & Aktivasi dari Owner",ownerWhatsappRef:"6281234567890",isNewRegistration:!0,registeredAt:"2026-12-06 10:15",driveFolderUrl:"https://drive.google.com/drive/folders/client-sdit03-auto",spreadsheetUrl:"https://docs.google.com/spreadsheets/d/client-sdit03-auto"},"TNT-SDS04-PELITA":{tenantId:"TNT-SDS04-PELITA",dbCode:"db_client_004",tenantName:"SDS 04 Pelita Kasih",schoolName:"SD SWASTA 04 PELITA KASIH",schoolNPSN:"20260404",email:"operator@sdspelita.sch.id",whatsapp:"6281944556677",adminName:"Maria Magdalena, S.E.",tenantStatus:"SUSPENDED",tenantPlan:"LIFETIME",paymentStatus:"DITANGGUHKAN",paymentNotes:"Akun ditangguhkan sementara oleh Owner untuk pengujian Suspend",ownerWhatsappRef:"6281234567890",isNewRegistration:!1,driveFolderUrl:"https://drive.google.com/drive/folders/client-sds04-auto",spreadsheetUrl:"https://docs.google.com/spreadsheets/d/client-sds04-auto"}}},tenantDatabases:{"TNT-SDN01-MERDEKA":{profile:{tenantName:"SDN 01 Merdeka Nusantara",schoolName:"SD NEGERI 01 MERDEKA NUSANTARA",schoolNPSN:"20260101",schoolNSS:"101020304001",address:"Jl. Pendidikan Merdeka No. 45, Kel. Sukamaju, Kec. Nusantara",district:"Tangerang",province:"Banten",postalCode:"15111",phone:"(021) 555-0192",email:"tatausaha@sdn01merdeka.sch.id",headmasterName:"Drs. H. Ahmad Suryadi, M.Pd.",headmasterNIP:"19680512 199203 1 008",kopHeader1:"PEMERINTAH KABUPATEN TANGERANG",kopHeader2:"DINAS PENDIDIKAN DAN KEBUDAYAAN",kopSubText:"Jl. Pendidikan Merdeka No. 45, Kel. Sukamaju, Kec. Nusantara \u2022 Telp: (021) 555-0192",logoLeftDataUrl:"",logoRightDataUrl:""},users:[{userId:"USR-001",username:"admin",password:"edudigital",fullName:"Rizky Pratama, S.Kom",role:"Tenant Admin",email:"admin@sdn01merdeka.sch.id",assignedClass:"ALL"},{userId:"USR-001B",username:"tatausaha@sdn01merdeka.sch.id",password:"edudigital",fullName:"Rizky Pratama, S.Kom",role:"Tenant Admin",email:"tatausaha@sdn01merdeka.sch.id",assignedClass:"ALL"},{userId:"USR-002",username:"kepsek",password:"edudigital",fullName:"Drs. H. Ahmad Suryadi, M.Pd.",role:"Kepala Sekolah",email:"kepsek@sdn01merdeka.sch.id",assignedClass:"ALL"},{userId:"USR-003",username:"operator",password:"edudigital",fullName:"Nadia Putri, A.Md",role:"Operator/Tata Usaha",email:"operator@sdn01merdeka.sch.id",assignedClass:"ALL"},{userId:"USR-004",username:"walikelas",password:"edudigital",fullName:"Budi Santoso, S.Pd.SD",role:"Wali Kelas",email:"budi.6a@sdn01merdeka.sch.id",assignedClass:"6A"},{userId:"USR-005",username:"guru",password:"edudigital",fullName:"Ratna Dewi, S.Pd",role:"Guru",email:"ratna.pjok@sdn01merdeka.sch.id",assignedClass:"ALL"}],students:[{studentId:"STD-2026-0001",nis:"212201001",nisn:"0148291045",nik:"3171011205140001",noKK:"3171010908120004",aktaRegNo:"3171-LU-15052014-0012",fullName:"Aisyah Putri Ramadhani",nickName:"Aisyah",gender:"P",birthPlace:"Jakarta",birthDate:"2014-05-12",religion:"Islam",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:1,siblingsCount:2,address:"Jl. Melati Indah Blok B2 No. 14",rt:"004",rw:"008",dusun:"Melati Indah",kelurahan:"Sukamaju",kecamatan:"Nusantara",postalCode:"15111",livingWith:"Bersama Orang Tua",distanceToSchool:"1.2 km",travelTimeMinutes:10,transport:"Antar Jemput",heightCm:146,weightKg:38,headCircumferenceCm:53,bloodType:"O",photoDataUrl:"",currentLevel:6,classroom:"6A",entryDate:"2021-07-12",entryType:"Siswa Baru Kelas 1",previousSchool:"TK Islam Al-Azhar 12",sttbNumber:"TK-2021-08912",status:"AKTIF",academicYear:"2026/2027",family:{fatherName:"Ir. Hendra Wijaya",fatherNik:"3171011004820002",fatherBirthYear:"1982",fatherEducation:"S1 Teknik Sipil",fatherJob:"Pegawai Swasta",fatherIncome:"Rp 5.000.000 - Rp 20.000.000",fatherPhone:"0812-8899-1122",motherName:"Dian Kartika Sari, S.E.",motherNik:"3171015508850003",motherBirthYear:"1985",motherEducation:"S1 Ekonomi",motherJob:"Wiraswasta",motherIncome:"Rp 5.000.000 - Rp 20.000.000",motherPhone:"0813-7766-5544",guardianName:"-",guardianNik:"-",guardianRelation:"-",guardianJob:"-",guardianPhone:"-"},classHistory:[{level:1,classroom:"1A",year:"2021/2022",homeroom:"Sri Wahyuni, S.Pd",result:"Naik ke Kelas 2"},{level:2,classroom:"2A",year:"2022/2023",homeroom:"Rina Marlina, S.Pd",result:"Naik ke Kelas 3"},{level:3,classroom:"3A",year:"2023/2024",homeroom:"Dedi Kurniawan, S.Pd",result:"Naik ke Kelas 4"},{level:4,classroom:"4A",year:"2024/2025",homeroom:"Eko Prasetyo, S.Pd",result:"Naik ke Kelas 5"},{level:5,classroom:"5A",year:"2025/2026",homeroom:"Nurul Hidayah, S.Pd",result:"Naik ke Kelas 6"},{level:6,classroom:"6A",year:"2026/2027",homeroom:"Budi Santoso, S.Pd.SD",result:"Sedang Berjalan"}],grades:[{year:"2025/2026",semester:"Genap",level:5,scores:{PKN:90,BIN:92,MTK:89,IPAS:91,PJOK:88,SBDP:93},avg:90.5},{year:"2026/2027",semester:"Ganjil",level:6,scores:{PKN:92,BIN:94,MTK:91,IPAS:93,PJOK:89,SBDP:95},avg:92.3}],achievements:[{date:"2025-10-18",title:"Juara 1 Olimpiade Sains Nasional (OSN) IPA Tingkat Kecamatan",level:"Kecamatan",organizer:"Dinas Pendidikan"},{date:"2026-02-14",title:"Juara 2 Lomba Cerdas Cermat MIPA SD",level:"Kota",organizer:"MKKS SD"}]},{studentId:"STD-2026-0002",nis:"212201002",nisn:"0147382910",nik:"3171012408140003",noKK:"3171011203130009",aktaRegNo:"3275-LU-28082014-0088",fullName:"Muhammad Rizki Alfarizi",nickName:"Rizki",gender:"L",birthPlace:"Bekasi",birthDate:"2014-08-24",religion:"Islam",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:2,siblingsCount:3,address:"Perum Griya Asri Blok D No. 7",rt:"002",rw:"011",dusun:"Griya Asri",kelurahan:"Sukamaju",kecamatan:"Nusantara",postalCode:"15111",livingWith:"Bersama Orang Tua",distanceToSchool:"2.5 km",travelTimeMinutes:15,transport:"Sepeda Motor",heightCm:149,weightKg:41,headCircumferenceCm:54,bloodType:"A",photoDataUrl:"",currentLevel:6,classroom:"6A",entryDate:"2021-07-12",entryType:"Siswa Baru Kelas 1",previousSchool:"PAUD Tunas Bangsa",sttbNumber:"PAUD-2021-0441",status:"AKTIF",academicYear:"2026/2027",family:{fatherName:"Taufik Hidayat, S.T.",fatherNik:"3275011402800001",fatherBirthYear:"1980",fatherEducation:"S1 Teknik Elektro",fatherJob:"BUMN",fatherIncome:"Rp 5.000.000 - Rp 20.000.000",fatherPhone:"0811-2233-4455",motherName:"Yulianti, S.Pd",motherNik:"3275014807830002",motherBirthYear:"1983",motherEducation:"S1 Pendidikan",motherJob:"PNS / ASN",motherIncome:"Rp 5.000.000 - Rp 20.000.000",motherPhone:"0812-3344-5566",guardianName:"-",guardianNik:"-",guardianRelation:"-",guardianJob:"-",guardianPhone:"-"},classHistory:[{level:1,classroom:"1A",year:"2021/2022",homeroom:"Sri Wahyuni, S.Pd",result:"Naik ke Kelas 2"},{level:2,classroom:"2A",year:"2022/2023",homeroom:"Rina Marlina, S.Pd",result:"Naik ke Kelas 3"},{level:3,classroom:"3A",year:"2023/2024",homeroom:"Dedi Kurniawan, S.Pd",result:"Naik ke Kelas 4"},{level:4,classroom:"4A",year:"2024/2025",homeroom:"Eko Prasetyo, S.Pd",result:"Naik ke Kelas 5"},{level:5,classroom:"5A",year:"2025/2026",homeroom:"Nurul Hidayah, S.Pd",result:"Naik ke Kelas 6"},{level:6,classroom:"6A",year:"2026/2027",homeroom:"Budi Santoso, S.Pd.SD",result:"Sedang Berjalan"}],grades:[{year:"2025/2026",semester:"Genap",level:5,scores:{PKN:86,BIN:85,MTK:94,IPAS:90,PJOK:92,SBDP:84},avg:88.5},{year:"2026/2027",semester:"Ganjil",level:6,scores:{PKN:88,BIN:87,MTK:96,IPAS:92,PJOK:93,SBDP:86},avg:90.3}],achievements:[{date:"2026-01-20",title:"Juara 1 Kejuaraan Karate O2SN SD",level:"Kota",organizer:"Dispora"}]},{studentId:"STD-2026-0003",nis:"242501018",nisn:"0174920184",nik:"3171010503170002",noKK:"3171010102160007",aktaRegNo:"3171-LU-09032017-0041",fullName:"Kevin Nathanael Simanjuntak",nickName:"Kevin",gender:"L",birthPlace:"Jakarta",birthDate:"2017-03-05",religion:"Kristen Protestan",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:1,siblingsCount:1,address:"Jl. Anggrek Bulan No. 19",rt:"001",rw:"005",dusun:"Anggrek",kelurahan:"Sukamaju",kecamatan:"Nusantara",postalCode:"15111",livingWith:"Bersama Orang Tua",distanceToSchool:"0.8 km",travelTimeMinutes:8,transport:"Jalan Kaki",heightCm:132,weightKg:30,headCircumferenceCm:51,bloodType:"B",photoDataUrl:"",currentLevel:3,classroom:"3A",entryDate:"2024-07-15",entryType:"Siswa Baru Kelas 1",previousSchool:"TK Kristen Pelita",sttbNumber:"TK-2024-1102",status:"AKTIF",academicYear:"2026/2027",family:{fatherName:"Hotman Simanjuntak, S.H.",fatherNik:"3171010809840004",fatherBirthYear:"1984",fatherEducation:"S1 Hukum",fatherJob:"Advokat",fatherIncome:"Lebih dari Rp 20.000.000",fatherPhone:"0815-9988-7766",motherName:"dr. Maria Ulfa",motherNik:"3171014411860005",motherBirthYear:"1986",motherEducation:"S1 Kedokteran",motherJob:"Dokter",motherIncome:"Lebih dari Rp 20.000.000",motherPhone:"0816-5544-3322",guardianName:"-",guardianNik:"-",guardianRelation:"-",guardianJob:"-",guardianPhone:"-"},classHistory:[{level:1,classroom:"1A",year:"2024/2025",homeroom:"Sri Wahyuni, S.Pd",result:"Naik ke Kelas 2"},{level:2,classroom:"2A",year:"2025/2026",homeroom:"Rina Marlina, S.Pd",result:"Naik ke Kelas 3"},{level:3,classroom:"3A",year:"2026/2027",homeroom:"Dedi Kurniawan, S.Pd",result:"Sedang Berjalan"}],grades:[{year:"2026/2027",semester:"Ganjil",level:3,scores:{PKN:91,BIN:89,MTK:93,IPAS:90,PJOK:90,SBDP:91},avg:90.7}],achievements:[]},{studentId:"STD-2026-0004",nis:"262701045",nisn:"0192837465",nik:"3171011811190005",noKK:"3171012204180003",aktaRegNo:"5171-LU-25112019-0019",fullName:"Ni Putu Ayu Lestari",nickName:"Ayu",gender:"P",birthPlace:"Denpasar",birthDate:"2019-11-18",religion:"Hindu",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:1,siblingsCount:1,address:"Komplek Taman Sari Blok C No. 3",rt:"007",rw:"003",dusun:"Taman Sari",kelurahan:"Sukamaju",kecamatan:"Nusantara",postalCode:"15111",livingWith:"Bersama Orang Tua",distanceToSchool:"1.9 km",travelTimeMinutes:12,transport:"Antar Jemput",heightCm:121,weightKg:24,headCircumferenceCm:49,bloodType:"AB",photoDataUrl:"",currentLevel:1,classroom:"1A",entryDate:"2026-07-13",entryType:"Siswa Baru Kelas 1",previousSchool:"TK Widya Kumara",sttbNumber:"TK-2026-0219",status:"BARU",academicYear:"2026/2027",family:{fatherName:"I Made Wirawan, S.Kom",fatherNik:"5171011206870001",fatherBirthYear:"1987",fatherEducation:"S1 Informatika",fatherJob:"IT Engineer",fatherIncome:"Rp 5.000.000 - Rp 20.000.000",fatherPhone:"0819-1122-3344",motherName:"Ni Luh Putu Sari",motherNik:"5171015009890002",motherBirthYear:"1989",motherEducation:"D3 Akuntansi",motherJob:"Karyawan Swasta",motherIncome:"Rp 5.000.000 - Rp 20.000.000",motherPhone:"0819-4433-2211",guardianName:"-",guardianNik:"-",guardianRelation:"-",guardianJob:"-",guardianPhone:"-"},classHistory:[{level:1,classroom:"1A",year:"2026/2027",homeroom:"Sri Wahyuni, S.Pd",result:"Sedang Berjalan"}],grades:[],achievements:[]}],graduationCandidates:[],transfers:[{transferId:"TRF-2026-001",type:"MUTASI_MASUK",studentName:"Zahra Aulia Khairunnisa",nisn:"0159988776",gender:"P",targetLevel:5,targetClass:"5A",motherName:"Siti Rahmawati",originSchool:"SDN 05 Cibinong, Kab. Bogor",destSchool:"SDN 01 Merdeka Nusantara",letterNumber:"421.2/194/SDN05/2026",date:"2026-09-14",reason:"Kepindahan tugas dinas orang tua ke Tangerang",status:"PENDING_APPROVAL"}],alumni:[{alumniId:"ALM-2026-001",nis:"202101004",nisn:"0134455667",fullName:"Farhan Maulana Malik",gender:"L",birthPlace:"Jakarta",birthDate:"2013-04-19",fatherName:"H. Lukman Hakim",gradYear:"2025/2026",gradDate:"2026-06-15",diplomaNo:"DN-01/D-SD/K13/26/004192",sklNo:"421.2/210/SKL/2026",finalAvg:91.8,nextSchool:"SMP Negeri 1 Nusantara"},{alumniId:"ALM-2026-002",nis:"202101009",nisn:"0139988112",fullName:"Salsabila Azzahra Putri",gender:"P",birthPlace:"Bandung",birthDate:"2013-09-02",fatherName:"Drs. Bambang Sutrisno",gradYear:"2025/2026",gradDate:"2026-06-15",diplomaNo:"DN-01/D-SD/K13/26/004193",sklNo:"421.2/211/SKL/2026",finalAvg:94.2,nextSchool:"SMP Labschool Nusantara"}],archives:[{docId:"DOC-001",studentId:"STD-2026-0001",studentName:"Aisyah Putri Ramadhani",category:"Akta Kelahiran",fileName:"Akta_Aisyah_2014.pdf",mimeType:"application/pdf",dataUrl:"",size:"1.4 MB",uploadedAt:"2026-07-14 09:20",drivePath:"/ARSIP_DIGITAL_SISWA/0148291045_Aisyah Putri Ramadhani_6A/Akta Kelahiran/",version:1,status:"TERVERIFIKASI"},{docId:"DOC-002",studentId:"STD-2026-0001",studentName:"Aisyah Putri Ramadhani",category:"Kartu Keluarga (KK)",fileName:"KK_HendraWijaya_2025.pdf",mimeType:"application/pdf",dataUrl:"",size:"2.1 MB",uploadedAt:"2026-07-14 09:22",drivePath:"/ARSIP_DIGITAL_SISWA/0148291045_Aisyah Putri Ramadhani_6A/Kartu Keluarga (KK)/",version:1,status:"TERVERIFIKASI"},{docId:"DOC-003",studentId:"STD-2026-0002",studentName:"Muhammad Rizki Alfarizi",category:"Ijazah TK / PAUD",fileName:"STTB_PAUD_Rizki.pdf",mimeType:"application/pdf",dataUrl:"",size:"1.1 MB",uploadedAt:"2026-07-15 10:05",drivePath:"/ARSIP_DIGITAL_SISWA/0147382910_Muhammad Rizki Alfarizi_6A/Ijazah TK / PAUD/",version:1,status:"TERVERIFIKASI"}],masterData:{academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF",startDate:"2026-07-13",endDate:"2027-06-19"},{id:"AY-2025",name:"2025/2026",semester:"Genap",status:"ARSIP",startDate:"2025-07-14",endDate:"2026-06-20"}],classrooms:[{id:"CLS-1A",level:1,name:"1A",homeroom:"Sri Wahyuni, S.Pd",capacity:28},{id:"CLS-2A",level:2,name:"2A",homeroom:"Rina Marlina, S.Pd",capacity:28},{id:"CLS-3A",level:3,name:"3A",homeroom:"Dedi Kurniawan, S.Pd",capacity:30},{id:"CLS-4A",level:4,name:"4A",homeroom:"Eko Prasetyo, S.Pd",capacity:30},{id:"CLS-5A",level:5,name:"5A",homeroom:"Nurul Hidayah, S.Pd",capacity:30},{id:"CLS-6A",level:6,name:"6A",homeroom:"Budi Santoso, S.Pd.SD",capacity:30}],subjects:[{code:"PKN",name:"Pendidikan Pancasila",kkm:75,activeForGrades:!0},{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0},{code:"MTK",name:"Matematika",kkm:72,activeForGrades:!0},{code:"IPAS",name:"Ilmu Pengetahuan Alam dan Sosial (IPAS)",kkm:75,activeForGrades:!0},{code:"PJOK",name:"Pendidikan Jasmani, Olahraga, dan Kesehatan",kkm:75,activeForGrades:!0},{code:"SBDP",name:"Seni Budaya dan Prakarya",kkm:75,activeForGrades:!0},{code:"PAI",name:"Pendidikan Agama dan Budi Pekerti",kkm:75,activeForGrades:!1},{code:"BING",name:"Bahasa Inggris",kkm:75,activeForGrades:!1}]}},"TNT-SDN02-HARAPAN":{profile:{tenantName:"SDN 02 Harapan Bangsa",schoolName:"SD NEGERI 02 HARAPAN BANGSA",schoolNPSN:"20260202",schoolNSS:"101020304002",address:"Jl. Cendekia Raya No. 12, Kec. Harapan",district:"Kota Bandung",province:"Jawa Barat",postalCode:"40115",phone:"(022) 720-8811",email:"info@sdn02harapan.sch.id",headmasterName:"Hj. Siti Aminah, S.Pd., M.M.",headmasterNIP:"19710820 199512 2 003",kopHeader1:"PEMERINTAH KOTA BANDUNG",kopHeader2:"DINAS PENDIDIKAN",kopSubText:"Jl. Cendekia Raya No. 12, Kec. Harapan, Kota Bandung \u2022 Telp: (022) 720-8811",logoLeftDataUrl:"",logoRightDataUrl:""},users:[{userId:"USR-201",username:"info@sdn02harapan.sch.id",password:"edudigital",fullName:"Hj. Siti Aminah, S.Pd., M.M.",role:"Tenant Admin",email:"info@sdn02harapan.sch.id",assignedClass:"ALL"},{userId:"USR-202",username:"admin",password:"edudigital",fullName:"Admin SDN 02 Harapan",role:"Tenant Admin",email:"info@sdn02harapan.sch.id",assignedClass:"ALL"}],students:[{studentId:"STD-02-001",nis:"232402001",nisn:"0156677889",nik:"3273011504160002",noKK:"3273010908120001",aktaRegNo:"3273-LU-15042016-0021",fullName:"Naufal Dzaki Pratama",nickName:"Naufal",gender:"L",birthPlace:"Bandung",birthDate:"2016-04-15",religion:"Islam",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:1,siblingsCount:1,address:"Jl. Asia Afrika No. 88, Bandung",rt:"003",rw:"005",dusun:"Harapan",kelurahan:"Braga",kecamatan:"Sumur Bandung",postalCode:"40111",livingWith:"Bersama Orang Tua",distanceToSchool:"1.5 km",travelTimeMinutes:10,transport:"Antar Jemput",heightCm:138,weightKg:32,headCircumferenceCm:52,bloodType:"A",photoDataUrl:"",currentLevel:4,classroom:"4A",entryDate:"2023-07-17",entryType:"Siswa Baru Kelas 1",previousSchool:"TK Pertiwi Bandung",sttbNumber:"TK-2023-0192",status:"AKTIF",academicYear:"2026/2027",family:{fatherName:"Dedi Supriadi",fatherNik:"3273011004820009",fatherBirthYear:"1982",fatherEducation:"S1",fatherJob:"Pegawai Swasta",fatherIncome:"Rp 5.000.000 - Rp 20.000.000",fatherPhone:"0812-2211-3344",motherName:"Rina Kurniawati",motherNik:"3273015508850008",motherBirthYear:"1985",motherEducation:"S1",motherJob:"Guru",motherIncome:"Rp 5.000.000 - Rp 20.000.000",motherPhone:"0813-4455-6677",guardianName:"-",guardianNik:"-",guardianRelation:"-",guardianJob:"-",guardianPhone:"-"},classHistory:[{level:4,classroom:"4A",year:"2026/2027",homeroom:"Wali Kelas 4A",result:"Sedang Berjalan"}],grades:[],achievements:[]}],graduationCandidates:[],transfers:[],alumni:[],archives:[],masterData:{academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF"}],classrooms:[{id:"CLS-1A",level:1,name:"1A",homeroom:"Wali Kelas 1A",capacity:28},{id:"CLS-4A",level:4,name:"4A",homeroom:"Wali Kelas 4A",capacity:30},{id:"CLS-6A",level:6,name:"6A",homeroom:"Wali Kelas 6A",capacity:30}],subjects:[{code:"PKN",name:"Pendidikan Pancasila",kkm:75,activeForGrades:!0},{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0},{code:"MTK",name:"Matematika",kkm:72,activeForGrades:!0},{code:"IPAS",name:"IPAS",kkm:75,activeForGrades:!0}]}},"TNT-SDIT03-ALAZHAR":{profile:{tenantName:"SDIT 03 Cendekia Nusantara",schoolName:"SD ISLAM TERPADU 03 CENDEKIA NUSANTARA",schoolNPSN:"20260303",schoolNSS:"-",address:"Jl. Raya Serpong KM 8, Tangerang Selatan",district:"Tangerang",province:"Banten",postalCode:"15310",phone:"085711223344",email:"admin@sdit03cendekia.sch.id",headmasterName:"Ustadz Fauzan Hakim, S.Pd.I",headmasterNIP:"-",kopHeader1:"YAYASAN PENDIDIKAN CENDEKIA NUSANTARA",kopHeader2:"SD ISLAM TERPADU 03 CENDEKIA NUSANTARA",kopSubText:"Jl. Raya Serpong KM 8, Kota Tangerang Selatan",logoLeftDataUrl:"",logoRightDataUrl:""},users:[{userId:"USR-301",username:"admin@sdit03cendekia.sch.id",password:"edudigital",fullName:"Ustadz Fauzan Hakim, S.Pd.I",role:"Tenant Admin",email:"admin@sdit03cendekia.sch.id",assignedClass:"ALL"}],students:[{studentId:"STD-03-001",nis:"262703001",nisn:"0181122334",nik:"3674011009180005",noKK:"3674010102170001",aktaRegNo:"3674-LU-10092018-0041",fullName:"Khadijah Azzahra Humaira",nickName:"Khadijah",gender:"P",birthPlace:"Tangerang",birthDate:"2018-09-10",religion:"Islam",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:1,siblingsCount:1,address:"Perum BSD Sektor 12 Blok E No. 5",rt:"002",rw:"009",dusun:"BSD",kelurahan:"Rawa Buntu",kecamatan:"Serpong",postalCode:"15318",livingWith:"Bersama Orang Tua",distanceToSchool:"2.0 km",travelTimeMinutes:12,transport:"Antar Jemput",heightCm:126,weightKg:26,headCircumferenceCm:50,bloodType:"O",photoDataUrl:"",currentLevel:2,classroom:"2A",entryDate:"2025-07-14",entryType:"Siswa Baru Kelas 1",previousSchool:"TKIT Cendekia",sttbNumber:"TKIT-2025-0088",status:"AKTIF",academicYear:"2026/2027",family:{fatherName:"dr. Faris Al-Farisi",fatherNik:"3674010809840001",fatherBirthYear:"1984",fatherEducation:"S1 Kedokteran",fatherJob:"Dokter",fatherIncome:"Lebih dari Rp 20.000.000",fatherPhone:"0811-9988-7766",motherName:"apt. Nabila Syakieb, S.Farm",motherNik:"3674014411860002",motherBirthYear:"1986",motherEducation:"S1 Farmasi",motherJob:"Apoteker",motherIncome:"Rp 5.000.000 - Rp 20.000.000",motherPhone:"0812-5544-3322",guardianName:"-",guardianNik:"-",guardianRelation:"-",guardianJob:"-",guardianPhone:"-"},classHistory:[{level:2,classroom:"2A",year:"2026/2027",homeroom:"Ustadzah Amina, S.Pd",result:"Sedang Berjalan"}],grades:[],achievements:[]}],graduationCandidates:[],transfers:[],alumni:[],archives:[],masterData:{academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF"}],classrooms:[{id:"CLS-1A",level:1,name:"1A",homeroom:"Ustadzah Fatimah, S.Pd",capacity:25},{id:"CLS-2A",level:2,name:"2A",homeroom:"Ustadzah Amina, S.Pd",capacity:25}],subjects:[{code:"PAI",name:"Pendidikan Agama Islam",kkm:80,activeForGrades:!0},{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0},{code:"MTK",name:"Matematika",kkm:75,activeForGrades:!0}]}},"TNT-SDS04-PELITA":{profile:{tenantName:"SDS 04 Pelita Kasih",schoolName:"SD SWASTA 04 PELITA KASIH",schoolNPSN:"20260404",schoolNSS:"-",address:"Jl. Gatot Subroto No. 21, Medan",district:"Kota Medan",province:"Sumatera Utara",postalCode:"20112",phone:"081944556677",email:"operator@sdspelita.sch.id",headmasterName:"Drs. Andreas Hutapea",headmasterNIP:"-",kopHeader1:"YAYASAN PELITA KASIH INDONESIA",kopHeader2:"SD SWASTA 04 PELITA KASIH",kopSubText:"Jl. Gatot Subroto No. 21, Kota Medan",logoLeftDataUrl:"",logoRightDataUrl:""},users:[{userId:"USR-401",username:"operator@sdspelita.sch.id",password:"edudigital",fullName:"Maria Magdalena, S.E.",role:"Tenant Admin",email:"operator@sdspelita.sch.id",assignedClass:"ALL"}],students:[],graduationCandidates:[],transfers:[],alumni:[],archives:[],masterData:{academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF"}],classrooms:[{id:"CLS-1A",level:1,name:"1A",homeroom:"Wali Kelas 1A",capacity:28}],subjects:[{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0}]}}}},App={state:{session:null,currentRoute:"dashboard",selectedStudentId:null,selectedBukuIndukTab:"identitas",bukuIndukClassFilter:"ALL",academicYear:"2026/2027",searchQuery:"",archiveSearch:"",archiveCategoryFilter:"ALL",expandedArchiveFolders:{},selectedGradeClasses:null,transferReportFilter:"ALL",chartInstance:null,logoClickCount:0,logoClickTimer:null,isSubmittingRegistration:!1,isPrinting:!1},getActiveTenantDB(){if(!this.state.session||this.state.session.role==="SaaS Super Admin")return null;const a=this.state.session.tenantId;if(!a)return null;if(!MockStore.tenantDatabases[a]){const e=MockStore.centralDB.tenants[a]||{};MockStore.tenantDatabases[a]={profile:{tenantName:e.tenantName||e.schoolName||this.state.session.fullName||"Sekolah Baru",schoolName:(e.schoolName||e.tenantName||"SEKOLAH BARU").toUpperCase(),schoolNPSN:e.schoolNPSN||"-",schoolNSS:"-",address:"Alamat belum dilengkapi",district:"Tangerang",province:"-",postalCode:"-",phone:e.whatsapp||"-",email:e.email||this.state.session.username||"-",headmasterName:e.adminName||this.state.session.fullName||"-",headmasterNIP:"-",kopHeader1:"PEMERINTAH KABUPATEN / KOTA",kopHeader2:"DINAS PENDIDIKAN DAN KEBUDAYAAN",kopSubText:"NPSN: "+(e.schoolNPSN||"-")+" \u2022 Email: "+(e.email||"-"),logoLeftDataUrl:"",logoRightDataUrl:""},users:[],students:[],graduationCandidates:[],transfers:[],alumni:[],archives:[],auditLogs:[],masterData:{academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF"}],classrooms:[],subjects:[{code:"PKN",name:"Pendidikan Pancasila",kkm:75,activeForGrades:!0},{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0},{code:"MTK",name:"Matematika",kkm:72,activeForGrades:!0},{code:"IPAS",name:"Ilmu Pengetahuan Alam dan Sosial (IPAS)",kkm:75,activeForGrades:!0}]}}}const t=MockStore.tenantDatabases[a];return(!t.profile.district||t.profile.district==="Indonesia")&&(t.profile.district="Tangerang"),t.students=t.students||[],t.graduationCandidates=t.graduationCandidates||[],t.transfers=t.transfers||[],t.alumni=t.alumni||[],t.archives=t.archives||[],t.auditLogs=t.auditLogs||[],t.masterData=t.masterData||{},t.masterData.academicYears=t.masterData.academicYears&&t.masterData.academicYears.length>0?t.masterData.academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF"}],t.masterData.classrooms=t.masterData.classrooms||[],this.syncClassroomsFromStudents(t),t.masterData.subjects=t.masterData.subjects&&t.masterData.subjects.length>0?t.masterData.subjects:[{code:"PKN",name:"Pendidikan Pancasila",kkm:75,activeForGrades:!0},{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0},{code:"MTK",name:"Matematika",kkm:72,activeForGrades:!0},{code:"IPAS",name:"Ilmu Pengetahuan Alam dan Sosial (IPAS)",kkm:75,activeForGrades:!0}],t},syncClassroomsFromStudents(a){if(!a||!a.masterData)return[];a.masterData.classrooms=a.masterData.classrooms||[];const t=new Map(a.masterData.classrooms.map(e=>[String(e.name).toUpperCase(),e]));return(a.students||[]).forEach(e=>{const s=String(e.classroom||"").trim().toUpperCase();if(s&&!t.has(s)){const n=Number(e.currentLevel)||parseInt(s.charAt(0),10)||1,r=e.classHistory&&e.classHistory.length>0?e.classHistory[e.classHistory.length-1]:null,i={id:"CLS-"+s,level:n,name:s,homeroom:r&&r.homeroom?r.homeroom:"Wali Kelas "+s,capacity:30};a.masterData.classrooms.push(i),t.set(s,i)}}),a.masterData.classrooms.length===0&&[1,2,3,4,5,6].forEach(e=>{const s=`${e}A`;a.masterData.classrooms.push({id:`CLS-${s}`,level:e,name:s,homeroom:`Wali Kelas ${s}`,capacity:30})}),a.masterData.classrooms.sort((e,s)=>String(e.name).localeCompare(String(s.name),"id",{numeric:!0})),a.masterData.classrooms},getActiveTenantMeta(){if(!this.state.session)return null;const a=this.state.session.tenantId;return!MockStore.centralDB.tenants[a]&&a&&a!=="CENTRAL_DB"&&(MockStore.centralDB.tenants[a]={tenantId:a,dbCode:this.state.session.dbCode||"db_client_active",tenantName:this.state.session.fullName||"Sekolah Klien",schoolName:(this.state.session.fullName||"SEKOLAH KLIEN").toUpperCase(),schoolNPSN:"-",email:this.state.session.username||"-",tenantStatus:"ACTIVE",tenantPlan:"LIFETIME"}),MockStore.centralDB.tenants[a]||null},renderIcons(){typeof lucide<"u"&&lucide.createIcons&&lucide.createIcons()},formatTempatTanggalTtd(a,t){const e=["Januari","Februari","Maret","April","Mei","Juni","Juli","Agustus","September","Oktober","November","Desember"],s=String(a||"").trim(),n=!s||s.toLowerCase()==="indonesia"||s==="-"?"Tangerang":s;let r=null;if(t&&/^\d{4}-\d{2}-\d{2}/.test(String(t))){const o=String(t).slice(0,10).split("-");r=new Date(Number(o[0]),Number(o[1])-1,Number(o[2]))}else r=new Date;isNaN(r.getTime())&&(r=new Date);const i=String(r.getDate()).padStart(2,"0"),l=e[r.getMonth()],c=r.getFullYear();return`${n}, ${i} ${l} ${c}`},applyPlatformBranding(){const a=MockStore.centralDB.ownerConfig,t=document.getElementById("landing-brand-name"),e=document.getElementById("landing-brand-logo-box");t&&(t.textContent=a.platformName||"BUKU INDUK"),e&&(a.platformLogoDataUrl?(e.className="w-12 h-12 flex items-center justify-center overflow-hidden group-active:scale-95 transition",e.innerHTML=`<img src="${Security.safeImgSrc(a.platformLogoDataUrl)}" alt="Logo Platform" class="w-full h-full object-contain" />`):(e.className="w-12 h-12 rounded-2xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30 overflow-hidden group-active:scale-95 transition",e.innerHTML='<i data-lucide="book-open-check" class="w-6 h-6 text-white"></i>')),this.renderIcons()},loadPersistedSaaSState(){try{if(!IS_PREVIEW){const r=localStorage.getItem("BID_SAAS_OWNER_CONFIG");if(r){const l=JSON.parse(r);delete l.ownerPassword,delete l.ownerUsername,Object.assign(MockStore.centralDB.ownerConfig,l)}const i=sessionStorage.getItem("BID_SAAS_TENANT_DBS_S");i&&Object.entries(JSON.parse(i)).forEach(([l,c])=>{MockStore.tenantDatabases[l]=c});return}const a=localStorage.getItem("BID_SAAS_DELETED_TENANTS"),t=new Set(a?JSON.parse(a):[]),e=localStorage.getItem("BID_SAAS_OWNER_CONFIG");e&&Object.assign(MockStore.centralDB.ownerConfig,JSON.parse(e));const s=localStorage.getItem("BID_SAAS_TENANTS_REGISTRY");if(s){const r=JSON.parse(s);Object.entries(r).forEach(([i,l])=>{if(t.has(String(i)))return;const c=Object.keys(MockStore.centralDB.tenants).find(o=>{const p=MockStore.centralDB.tenants[o];return p.email&&l.email&&String(p.email).toLowerCase()===String(l.email).toLowerCase()||p.schoolNPSN&&l.schoolNPSN&&String(p.schoolNPSN)===String(l.schoolNPSN)&&o!==i});c&&c!==i&&delete MockStore.centralDB.tenants[c],MockStore.centralDB.tenants[i]=l})}t.forEach(r=>{delete MockStore.centralDB.tenants[r],delete MockStore.tenantDatabases[r]});const n=localStorage.getItem("BID_SAAS_TENANT_DBS");if(n){const r=JSON.parse(n);Object.entries(r).forEach(([i,l])=>{t.has(String(i))||(MockStore.tenantDatabases[i]=l)})}}catch{}},persistSaaSState(){this._persistTimer||(this._persistTimer=setTimeout(()=>{this._persistTimer=null,this.persistSaaSStateNow()},250))},flushPersist(){this._persistTimer&&(clearTimeout(this._persistTimer),this._persistTimer=null,this.persistSaaSStateNow())},persistSaaSStateNow(){try{if(!IS_PREVIEW){const a=Object.assign({},MockStore.centralDB.ownerConfig);delete a.ownerPassword,delete a.ownerUsername,localStorage.setItem("BID_SAAS_OWNER_CONFIG",JSON.stringify(a));const t={};Object.keys(MockStore.tenantDatabases).forEach(e=>{t[e]=Security.stripSensitiveState(MockStore.tenantDatabases[e])}),sessionStorage.setItem("BID_SAAS_TENANT_DBS_S",JSON.stringify(t));return}localStorage.setItem("BID_SAAS_OWNER_CONFIG",JSON.stringify(MockStore.centralDB.ownerConfig)),localStorage.setItem("BID_SAAS_TENANTS_REGISTRY",JSON.stringify(MockStore.centralDB.tenants)),localStorage.setItem("BID_SAAS_TENANT_DBS",JSON.stringify(MockStore.tenantDatabases))}catch{}},markTenantDeletedLocally(a){if(IS_PREVIEW)try{const t=localStorage.getItem("BID_SAAS_DELETED_TENANTS"),e=t?JSON.parse(t):[];e.includes(String(a))||e.push(String(a)),localStorage.setItem("BID_SAAS_DELETED_TENANTS",JSON.stringify(e))}catch{}},init(){if(window.addEventListener("pagehide",()=>{this.flushPersist(),this.flushPush()}),this.enhancePasswordFields(),new MutationObserver(()=>{this._eyeRaf||(this._eyeRaf=requestAnimationFrame(()=>{this._eyeRaf=0,this.enhancePasswordFields()}))}).observe(document.body,{childList:!0,subtree:!0}),this.initGoogleLogin(),!IS_PREVIEW&&"serviceWorker"in navigator&&(window.APP_CONFIG&&window.APP_CONFIG.DISABLE_SW?navigator.serviceWorker.getRegistrations().then(t=>t.forEach(e=>e.unregister())).catch(()=>{}):location.protocol==="https:"&&(window.addEventListener("load",()=>{navigator.serviceWorker.register("sw.js").catch(()=>{})}),navigator.serviceWorker.addEventListener("message",t=>{t.data&&t.data.type==="UPDATE_READY"&&this.toast("Versi baru aplikasi tersedia. Muat ulang halaman untuk memperbarui.","info")}))),document.addEventListener("visibilitychange",()=>{document.hidden&&(this.flushPersist(),this.flushPush())}),IS_PREVIEW){const t=document.getElementById("preview-credentials-box");t&&t.classList.remove("hidden")}else{try{["BID_SAAS_TENANT_DBS","BID_SAAS_TENANTS_REGISTRY","BID_SAAS_OWNER_FAST_AUTH","BID_SAAS_DELETED_TENANTS"].forEach(e=>localStorage.removeItem(e))}catch{}MockStore.centralDB.ownerConfig.ownerPassword="",MockStore.centralDB.tenants={},MockStore.tenantDatabases={};const t=document.getElementById("preview-credentials-box");t&&t.remove()}this.loadPersistedSaaSState(),window.addEventListener("storage",t=>{if(t.key==="BID_SAAS_TENANTS_REGISTRY"||t.key==="BID_SAAS_OWNER_CONFIG"||t.key==="BID_SAAS_NEW_REG_PING"||t.key==="BID_SAAS_DELETED_TENANTS"){const e=Object.values(MockStore.centralDB.tenants).filter(n=>n.isNewRegistration).length;this.loadPersistedSaaSState(),this.applyPlatformBranding(),this.populateTenantDropdown();const s=document.getElementById("login-username");if(!this.state.session&&s&&this.handleLoginUsernameInput(s.value),this.state.session&&this.state.session.role!=="SaaS Super Admin"){const n=MockStore.centralDB.tenants[this.state.session.tenantId];if(!n||n.tenantStatus==="SUSPENDED"){this.toast("Akses sekolah Anda telah dihapus atau ditangguhkan oleh Owner.","error"),this.logout();return}}if(this.state.session&&this.state.session.role==="SaaS Super Admin"){const n=Object.values(MockStore.centralDB.tenants).filter(r=>r.isNewRegistration).length;if(this.renderSidebar(),(this.state.currentRoute==="dashboard"||this.state.currentRoute==="tenants")&&this.navigate(this.state.currentRoute),n>e){const r=Object.values(MockStore.centralDB.tenants).find(i=>i.isNewRegistration);this.toast(`Registrasi Klien Baru Masuk: ${r?r.schoolName:"Sekolah Baru"}!`,"info")}}}}),setInterval(()=>{if(!(!IS_PREVIEW&&document.hidden)&&this.state.session&&this.state.session.role==="SaaS Super Admin")if(!IS_PREVIEW)this.syncTenantsFromCentralDB(!0);else{const t=Object.keys(MockStore.centralDB.tenants).join(",");this.loadPersistedSaaSState();const e=Object.keys(MockStore.centralDB.tenants).join(",");t!==e&&(this.renderSidebar(),(this.state.currentRoute==="dashboard"||this.state.currentRoute==="tenants")&&this.navigate(this.state.currentRoute))}},IS_PREVIEW?2500:3e4),setInterval(()=>{!IS_PREVIEW&&!document.hidden&&(!this.state.session||this.state.session.role!=="SaaS Super Admin")&&this.syncTenantsFromCentralDB(!1)},6e4),this.applyPlatformBranding(),this.populateTenantDropdown(),this.populateAcademicYearFilter();const a=document.getElementById("env-badge");a&&(a.textContent=IS_PREVIEW?"MODE PREVIEW SAAS":"PRODUCTION LIVE",a.className=IS_PREVIEW?"px-2.5 py-1 rounded-full bg-yellow-400/20 text-yellow-300 font-semibold":"px-2.5 py-1 rounded-full bg-emerald-400/20 text-emerald-300 font-semibold");try{const t=sessionStorage.getItem("BID_SD_SESSION");if(t){const e=JSON.parse(t);if(e&&!IS_PREVIEW){const s=Security.decodeTokenPayload(e.sessionToken);!s||!s.expiresAt||Date.now()>=s.expiresAt?(sessionStorage.removeItem("BID_SD_SESSION"),e.expiresAt=1):(e.role=s.role,e.tenantId=s.tenantId,e.userId=s.userId,e.username=s.username||e.username,e.dbCode=s.dbCode||e.dbCode,e.expiresAt=s.expiresAt,this.state.tenantStateLoaded=!1)}if(e&&(!e.expiresAt||Date.now()<e.expiresAt)){this.state.session=e,this.enterApp(),IS_PREVIEW||(this.syncTenantsFromCentralDB(!1),e.role!=="SaaS Super Admin"&&this.syncActiveTenantFromGAS());return}}}catch{}this.clearAllAuthInputs(),this.renderIcons(),IS_PREVIEW||this.syncTenantsFromCentralDB(!1)},populateTenantDropdown(){const a=document.getElementById("login-tenant");if(!a)return;const t=Object.values(MockStore.centralDB.tenants).filter(e=>e.tenantStatus==="ACTIVE");a.value&&!MockStore.centralDB.tenants[a.value]&&(a.value=""),!a.value&&t.length===1&&(a.value=t[0].tenantId)},populateAcademicYearFilter(){const a=document.getElementById("global-ay-filter");if(!a)return;const t=this.getActiveTenantDB(),e=t&&t.masterData&&t.masterData.academicYears?t.masterData.academicYears:[{name:"2026/2027",status:"AKTIF"},{name:"2025/2026",status:"ARSIP"}];a.innerHTML=e.map(s=>`
          <option value="${Security.escapeHtml(s.name)}" ${s.name===this.state.academicYear?"selected":""}>
            TA ${Security.escapeHtml(s.name)} (${Security.escapeHtml(s.status)})
          </option>
        `).join("")},switchAuthMode(a){const t=document.getElementById("auth-pane-login"),e=document.getElementById("auth-pane-register"),s=document.getElementById("tab-btn-login"),n=document.getElementById("tab-btn-register");a==="register"?(t?.classList.add("hidden"),e?.classList.remove("hidden"),n&&(n.className="py-2.5 px-4 rounded-xl text-xs font-bold bg-yellow-400 text-slate-900 shadow-md flex items-center justify-center gap-2"),s&&(s.className="py-2.5 px-4 rounded-xl text-xs font-bold text-slate-300 hover:text-white flex items-center justify-center gap-2")):(e?.classList.add("hidden"),t?.classList.remove("hidden"),s&&(s.className="py-2.5 px-4 rounded-xl text-xs font-bold bg-blue-600 text-white shadow-md flex items-center justify-center gap-2"),n&&(n.className="py-2.5 px-4 rounded-xl text-xs font-bold text-slate-300 hover:text-white flex items-center justify-center gap-2")),this.renderIcons()},handleLogoTripleClick(){if(this.state.logoClickCount++,clearTimeout(this.state.logoClickTimer),this.state.logoClickCount>=3){this.state.logoClickCount=0,this.openOwnerLoginModal();return}this.state.logoClickTimer=setTimeout(()=>{this.state.logoClickCount=0},900)},openOwnerLoginModal(){IS_PREVIEW||this.syncTenantsFromCentralDB(!1),this.openModal("Otentikasi SaaS Super Admin (Owner)",`
          <form id="owner-login-form" onsubmit="App.handleOwnerLogin(event)" class="space-y-4">
            <div class="p-3.5 rounded-2xl bg-slate-900 text-white flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-yellow-400 text-slate-900 flex items-center justify-center shrink-0">
                <i data-lucide="shield-check" class="w-5 h-5"></i>
              </div>
              <div>
                <div class="text-xs font-extrabold uppercase tracking-wider text-yellow-400">Portal Khusus SaaS Owner</div>
                <div class="text-xs text-slate-300">Verifikasi lisensi klien, pengaturan WA Owner &amp; manajemen database.</div>
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Username Owner</label>
              <input type="text" id="owner-username" required value="" placeholder="superadmin" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-blue-600" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Kata Sandi Owner</label>
              <div class="relative">
                <input type="password" id="owner-password" required value="" placeholder="Masukkan sandi Owner..." class="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-blue-600" />
                <button type="button" onclick="App.togglePassword('owner-password', 'owner-pwd-eye')" class="absolute right-3 top-2.5 text-slate-400 hover:text-blue-600">
                  <i id="owner-pwd-eye" data-lucide="eye" class="w-4 h-4"></i>
                </button>
              </div>
            </div>
          </form>
        `,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold">Batal</button>
          <button type="submit" form="owner-login-form" class="px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-blue-700 text-white text-xs font-bold shadow-md">Masuk Portal Owner</button>
        `,"max-w-md"),setTimeout(()=>document.getElementById("owner-username")?.focus(),50)},async handleOwnerLogin(a){if(a.preventDefault(),this.state.isLoggingInOwner)return;const t=Security.sanitizeInput(document.getElementById("owner-username").value).trim().toLowerCase(),e=String(document.getElementById("owner-password").value||""),s=MockStore.centralDB.ownerConfig;if(!IS_PREVIEW){this.state.isLoggingInOwner=!0;const n=a&&a.target&&a.target.querySelector?a.target.querySelector('button[type="submit"]'):null;this.setBusy(n,!0,"Memverifikasi...");try{const r=await this.apiCall("authenticateUser","auth",{username:t,password:e});if(r&&r.data&&r.data.role==="SaaS Super Admin"&&r.data.sessionToken){this.state.session=r.data,sessionStorage.setItem("BID_SD_SESSION",JSON.stringify(this.state.session)),this.closeModal(),this.toast("Otentikasi Owner berhasil!","success"),this.enterApp(),this.syncTenantsFromCentralDB(!1);return}throw new Error("Akun bukan SaaS Super Admin (Owner).")}catch(r){this.toast(r.message||"Otentikasi Owner gagal.","error")}finally{this.state.isLoggingInOwner=!1,this.setBusy(n,!1)}return}if(t===(s.ownerUsername||"superadmin").toLowerCase()&&e===(s.ownerPassword||"edudigital")){this.state.session={sessionToken:"OWNER_HMAC_"+Date.now(),userId:"OWNER-001",username:t,fullName:s.ownerName||"Owner SaaS Buku Induk",role:"SaaS Super Admin",tenantId:"CENTRAL_DB",dbCode:"MASTER_SAAS_CENTRAL_DB",expiresAt:Date.now()+360*60*1e3},sessionStorage.setItem("BID_SD_SESSION",JSON.stringify(this.state.session)),this.closeModal(),this.toast("Selamat datang di Portal Owner SaaS!","success"),this.enterApp();return}this.toast("Username atau Kata Sandi Owner salah.","error")},async syncTenantsFromCentralDB(a=!1){if(!IS_PREVIEW)try{const t=Object.values(MockStore.centralDB.tenants).filter(r=>r.isNewRegistration).length,e={};Object.values(MockStore.centralDB.tenants).forEach(r=>{e[r.tenantId]=r.tenantStatus});const s=this.state.session&&this.state.session.role==="SaaS Super Admin",n=s?await this.apiCall("listAllTenantsForOwner","central",{}):await this.apiCall("listPublicTenants","central",{});if(n&&n.data){const r=Array.isArray(n.data)?n.data:n.data.tenants||[],i=this.state.ownerLogoLockUntil&&Date.now()<this.state.ownerLogoLockUntil;if(n.data.ownerConfig){n.data.ownerConfig.ownerWhatsapp&&(MockStore.centralDB.ownerConfig.ownerWhatsapp=n.data.ownerConfig.ownerWhatsapp),n.data.ownerConfig.platformName&&(MockStore.centralDB.ownerConfig.platformName=n.data.ownerConfig.platformName);{const o=MockStore.centralDB.ownerConfig.googleOauthClientId||"";MockStore.centralDB.ownerConfig.googleOauthClientId=n.data.ownerConfig.googleOauthClientId||"",o!==MockStore.centralDB.ownerConfig.googleOauthClientId&&setTimeout(()=>this.initGoogleLogin(),0)}!i&&typeof n.data.ownerConfig.platformLogoDataUrl=="string"&&n.data.ownerConfig.platformLogoDataUrl.length>0&&(MockStore.centralDB.ownerConfig.platformLogoDataUrl=n.data.ownerConfig.platformLogoDataUrl),this.applyPlatformBranding(),s&&this.updateShellBranding()}const l=new Set(r.map(o=>String(o.tenantId)));Object.keys(MockStore.centralDB.tenants).forEach(o=>{l.has(String(o))||(this.markTenantDeletedLocally(o),delete MockStore.centralDB.tenants[o],delete MockStore.tenantDatabases[o])}),r.forEach(o=>{const p=MockStore.centralDB.tenants[o.tenantId]||{},m=e[o.tenantId]&&e[o.tenantId]!=="ACTIVE"&&o.tenantStatus==="ACTIVE"||p.justActivatedByOwner;MockStore.centralDB.tenants[o.tenantId]=Object.assign({},p,o,{justActivatedByOwner:m})}),this.persistSaaSState(),this.populateTenantDropdown();const c=document.getElementById("login-username");if(!this.state.session&&c&&this.handleLoginUsernameInput(c.value),this.state.session&&!s){const o=r.find(p=>String(p.tenantId)===String(this.state.session.tenantId));if(!o){this.toast("Akun sekolah Anda telah dihapus oleh Owner SaaS.","error"),this.logout();return}if(o.tenantStatus==="SUSPENDED"){this.toast("Lisensi sekolah Anda ditangguhkan (SUSPENDED) oleh Owner SaaS.","error"),this.logout();return}}if(s){const o=Object.values(MockStore.centralDB.tenants).filter(p=>p.isNewRegistration).length;this.renderSidebar(),a&&o>t&&(this.toast("Notifikasi Realtime: Ada pendaftaran klien baru masuk!","info"),(this.state.currentRoute==="dashboard"||this.state.currentRoute==="tenants")&&this.navigate(this.state.currentRoute))}}}catch{}},clearAllAuthInputs(){const a=document.getElementById("login-username"),t=document.getElementById("login-password");a&&(a.value=""),t&&(t.value="")},togglePassword(a,t){const e=document.getElementById(a),s=document.getElementById(t);if(!e)return;const n=e.type==="password";e.type=n?"text":"password",s&&(s.setAttribute("data-lucide",n?"eye-off":"eye"),this.renderIcons())},fillDummyTenant(a,t,e){this.switchAuthMode("login");const s=document.getElementById("login-tenant"),n=document.getElementById("login-username"),r=document.getElementById("login-password");s&&(s.value=a),n&&(n.value=t),r&&(r.value=e),this.handleLoginUsernameInput(t)},resolveTenantByIdentifier(a,t=""){const e=String(a||"").trim().toLowerCase();if(!e)return null;if(t&&MockStore.centralDB.tenants[t]){const n=MockStore.centralDB.tenants[t],r=MockStore.tenantDatabases[t],i=n.email&&String(n.email).trim().toLowerCase()===e||n.schoolNPSN&&String(n.schoolNPSN).trim().toLowerCase()===e,l=r&&(r.users||[]).some(c=>c.username&&String(c.username).trim().toLowerCase()===e||c.email&&String(c.email).trim().toLowerCase()===e);if(i||l)return n}const s=Object.values(MockStore.centralDB.tenants).find(n=>n.email&&String(n.email).trim().toLowerCase()===e||n.schoolNPSN&&String(n.schoolNPSN).trim().toLowerCase()===e);if(s)return s;for(const[n,r]of Object.entries(MockStore.tenantDatabases))if((r.users||[]).find(l=>l.username&&String(l.username).trim().toLowerCase()===e||l.email&&String(l.email).trim().toLowerCase()===e)&&MockStore.centralDB.tenants[n])return MockStore.centralDB.tenants[n];return null},queueRemoteTenantResolve(a){const t=String(a||"").trim().toLowerCase();IS_PREVIEW||t.length<3||(this._resolveCache=this._resolveCache||{},this._resolveCache[t]===void 0&&(clearTimeout(this._resolveTimer),this._resolveTimer=setTimeout(async()=>{this._resolveCache[t]=null;try{const e=await this.apiCall("resolveTenant","central",{identifier:t}),s=e&&e.data;if(s&&s.found){MockStore.centralDB.tenants[s.tenantId]=Object.assign({},MockStore.centralDB.tenants[s.tenantId]||{},{tenantId:s.tenantId,schoolName:s.schoolName,tenantName:s.tenantName,schoolNPSN:s.schoolNPSN,tenantStatus:s.tenantStatus,dbCode:s.dbCode}),this._resolveCache[t]=s.tenantId;const n=document.getElementById("login-username");n&&String(n.value).trim().toLowerCase()===t&&this.handleLoginUsernameInput(n.value)}}catch{}},450)))},showDetectedTenantCard(a){const t=document.getElementById("auto-detected-tenant-box"),e=document.getElementById("auto-detected-tenant-name"),s=document.getElementById("auto-detected-tenant-meta");!t||!a||(t.classList.remove("hidden"),e&&(e.textContent=a.schoolName||a.tenantName),s&&(s.textContent=`NPSN: ${a.schoolNPSN||"-"} \u2022 DB: ${a.dbCode||"-"}`))},handleLoginUsernameInput(a){const t=String(a||"").trim(),e=document.getElementById("login-tenant"),s=document.getElementById("auto-detected-tenant-box"),n=document.getElementById("activation-realtime-banner"),r=document.getElementById("activation-realtime-text");if(!t){e&&(e.value=""),s?.classList.add("hidden"),n?.classList.add("hidden");return}let i=this.resolveTenantByIdentifier(t,"");if(!i&&!IS_PREVIEW){const l=(this._resolveCache||{})[t.toLowerCase()];l&&MockStore.centralDB.tenants[l]?i=MockStore.centralDB.tenants[l]:this.queueRemoteTenantResolve(t)}if(!i){e&&(e.value=""),s?.classList.add("hidden"),n?.classList.add("hidden");return}e&&(e.value=i.tenantId),i.tenantStatus==="ACTIVE"?(this.showDetectedTenantCard(i),i.justActivatedByOwner&&n&&(n.classList.remove("hidden"),r&&(r.textContent=`Akun ${i.schoolName} (${i.dbCode}) telah diverifikasi & diaktifkan oleh Owner. Silakan langsung login!`))):(s?.classList.add("hidden"),n?.classList.add("hidden"))},async handleClientRegistration(a){if(a.preventDefault(),this.state.isSubmittingRegistration)return;this.state.isSubmittingRegistration=!0,this.setBusy("btn-submit-registration",!0,"Mendaftarkan sekolah...");const t=a.target,e=new FormData(t),s=Security.sanitizeInput(e.get("npsn")),n=String(e.get("whatsapp")||"").trim()?Security.normalizeWhatsappNumber(e.get("whatsapp")):"",r=Security.sanitizeInput(e.get("schoolName")),i=Security.sanitizeInput(e.get("clientEmail")).toLowerCase(),l=Security.sanitizeInput(e.get("adminName")),c=String(e.get("password")||"");try{const o=Security.validatePassword(c);if(o)throw new Error(o);if(Object.values(MockStore.centralDB.tenants).find(f=>f.email&&String(f.email).toLowerCase()===i||f.schoolNPSN&&String(f.schoolNPSN)===s))throw new Error("NPSN atau Email sekolah ini sudah terdaftar. Silakan gunakan halaman Login atau hubungi Owner.");const d=Object.keys(MockStore.centralDB.tenants).length+1;let m=`db_client_${String(d).padStart(3,"0")}`,u=`TNT-${s}-${String(d).padStart(3,"0")}`;const h=Security.normalizeWhatsappNumber(MockStore.centralDB.ownerConfig.ownerWhatsapp||OWNER_WHATSAPP);let g={spreadsheetId:"",spreadsheetUrl:"",driveFolderId:"",driveFolderUrl:""};if(!IS_PREVIEW&&ClientGoogleOAuth.isConfigured()){this.toast("Menghubungkan akun Google Client untuk pembuatan Database & Drive pribadi...","info");const f=await ClientGoogleOAuth.requestAccessToken(i,"consent");if(f.email&&f.email!==i)throw new Error(`Email Google yang dipilih (${f.email}) harus sama dengan Email Aktif pendaftaran (${i}).`);g=await ClientGoogleOAuth.createClientOwnedDatabaseBundle(m,r)}if(!IS_PREVIEW){const f=g.spreadsheetId?"registerClientOwnedTenant":"registerAndProvisionTenant",y=await this.apiCall(f,"central",{npsn:s,whatsapp:n,schoolName:r,clientEmail:i,adminName:l,password:c,spreadsheetId:g.spreadsheetId,spreadsheetUrl:g.spreadsheetUrl,driveFolderId:g.driveFolderId,driveFolderUrl:g.driveFolderUrl});y&&y.data&&(y.data.tenantId&&(u=y.data.tenantId),y.data.dbCode&&(m=y.data.dbCode),y.data.ownerWhatsapp&&(MockStore.centralDB.ownerConfig.ownerWhatsapp=y.data.ownerWhatsapp)),this._resolveCache={}}MockStore.centralDB.tenants[u]={tenantId:u,dbCode:m,tenantName:r,schoolName:r.toUpperCase(),schoolNPSN:s,email:i,whatsapp:n,adminName:l,tenantStatus:"PENDING_VERIFICATION",tenantPlan:"LIFETIME",paymentStatus:"MENUNGGU KONFIRMASI OWNER",paymentNotes:g.spreadsheetId?"Client-Owned OAuth2 DB (100% Milik Client) \u2014 Menunggu Aktivasi Owner":"Pendaftaran Baru \u2014 Menunggu Verifikasi & Aktivasi Owner",ownerWhatsappRef:h,spreadsheetId:g.spreadsheetId,spreadsheetUrl:g.spreadsheetUrl,driveFolderId:g.driveFolderId,driveFolderUrl:g.driveFolderUrl,isNewRegistration:!0,registeredAt:new Date().toLocaleString("id-ID")},MockStore.tenantDatabases[u]={profile:{tenantName:r,schoolName:r.toUpperCase(),schoolNPSN:s,schoolNSS:"-",address:"Alamat sekolah belum dilengkapi",district:"Tangerang",province:"-",postalCode:"-",phone:n,email:i,headmasterName:l,headmasterNIP:"-",kopHeader1:"PEMERINTAH KABUPATEN / KOTA",kopHeader2:"DINAS PENDIDIKAN DAN KEBUDAYAAN",kopSubText:`NPSN: ${s} \u2022 Email: ${i}`,logoLeftDataUrl:"",logoRightDataUrl:""},users:[...IS_PREVIEW?[{userId:"USR-001",username:i,password:c,fullName:l,role:"Tenant Admin",email:i,assignedClass:"ALL"}]:[]],students:[],graduationCandidates:[],transfers:[],alumni:[],archives:[],auditLogs:[],masterData:{academicYears:[{id:"AY-2026",name:"2026/2027",semester:"Ganjil",status:"AKTIF"}],classrooms:[1,2,3,4,5,6].map(f=>({id:`CLS-${f}A`,level:f,name:`${f}A`,homeroom:`Wali Kelas ${f}A`,capacity:30})),subjects:[{code:"PKN",name:"Pendidikan Pancasila",kkm:75,activeForGrades:!0},{code:"BIN",name:"Bahasa Indonesia",kkm:75,activeForGrades:!0},{code:"MTK",name:"Matematika",kkm:72,activeForGrades:!0},{code:"IPAS",name:"Ilmu Pengetahuan Alam dan Sosial (IPAS)",kkm:75,activeForGrades:!0}]}},this.persistSaaSState();try{localStorage.setItem("BID_SAAS_NEW_REG_PING",String(Date.now()))}catch{}t.reset(),this.switchAuthMode("login");const v=document.getElementById("registration-success-banner"),b=document.getElementById("registered-db-code-label"),S=document.getElementById("registered-owner-wa-label"),x=document.getElementById("registered-wa-link"),A=Security.normalizeWhatsappNumber(MockStore.centralDB.ownerConfig.ownerWhatsapp||h);if(b&&(b.textContent=m),S&&(S.textContent=A),x){const f=encodeURIComponent(`Halo Owner SaaS Buku Induk Digital SD,

Saya baru saja mendaftarkan akun sekolah:
\u2022 Nama Sekolah: ${r.toUpperCase()}
\u2022 NPSN: ${s}
\u2022 Email Database: ${i}
\u2022 Kode DB: ${m}
\u2022 PIC / Admin: ${l}

Mohon verifikasi dan aktivasi lisensi aplikasi kami. Terima kasih.`);x.href=`https://wa.me/${A}?text=${f}`}v?.classList.remove("hidden");const k=document.getElementById("login-username"),w=document.getElementById("login-tenant");k&&(k.value=i),w&&(w.value=u),this.toast("Pendaftaran berhasil! Silakan klik tombol Chat WA Owner untuk aktivasi.","success"),this.renderIcons()}catch(o){this.toast(o.message,"error")}finally{this.state.isSubmittingRegistration=!1,this.setBusy("btn-submit-registration",!1)}},async handleLogin(a){if(a.preventDefault(),this.state.isLoggingInClient)return;const t=Security.sanitizeInput(document.getElementById("login-username").value).trim(),e=document.getElementById("login-password").value;let s=Security.sanitizeInput(document.getElementById("login-tenant").value).trim();try{if(!IS_PREVIEW){this.state.isLoggingInClient=!0,this.setBusy("login-btn",!0,"Memproses...");const r=await this.apiCall("authenticateUser","auth",{tenantId:s,username:t,password:e});this.completeClientLogin(r.data,"");return}const n=this.resolveTenantByIdentifier(t,s);if(n){if(n.tenantStatus==="SUSPENDED")throw new Error("LISENSI DITANGGUHKAN (SUSPENDED): Hubungi Owner SaaS untuk mengaktifkan kembali akses sekolah Anda.");if(n.tenantStatus==="PENDING_VERIFICATION"||n.tenantStatus!=="ACTIVE")throw new Error("Akun sekolah Anda masih menunggu verifikasi & aktivasi Owner SaaS.");s=n.tenantId;const r=MockStore.tenantDatabases[s],i=r?r.users.find(l=>(l.username===t||l.email===t)&&l.password===e):null;if(i){this.showDetectedTenantCard(n),this.state.session={sessionToken:"SIM_HMAC_"+btoa(i.userId+":"+s+":"+Date.now()),userId:i.userId,username:i.username,fullName:i.fullName,role:i.role,assignedClass:i.assignedClass,tenantId:s,dbCode:n.dbCode,expiresAt:Date.now()+14400*1e3},sessionStorage.setItem("BID_SD_SESSION",JSON.stringify(this.state.session)),this.toast(`Login berhasil! Terhubung ke ${this.state.session.dbCode}.`,"success"),this.enterApp();return}throw new Error("Email/Username atau Kata Sandi salah.")}throw new Error("Akun atau identitas sekolah tidak ditemukan.")}catch(n){this.toast(n.message,"error")}finally{this.state.isLoggingInClient=!1,this.setBusy("login-btn",!1)}},handleOwnerPlatformLogoUpload(a){const t=a.target.files&&a.target.files[0];if(!t)return;if(!/^image\/(png|jpeg|webp)$/.test(t.type)){this.toast("Logo harus berformat PNG, JPG, atau WebP.","error"),a.target.value="";return}if(t.size>3*1024*1024){this.toast("Ukuran logo maksimal 3 MB.","error"),a.target.value="";return}const e=new FileReader;e.onload=s=>{const n=new Image;n.onload=async()=>{let r="";const i=[[200,"image/png",.92],[160,"image/png",.92],[128,"image/png",.92],[160,"image/jpeg",.85],[128,"image/jpeg",.75],[96,"image/jpeg",.7]];for(const[c,o,p]of i){const d=Math.min(1,c/Math.max(n.width,n.height)),m=document.createElement("canvas");m.width=Math.max(1,Math.round(n.width*d)),m.height=Math.max(1,Math.round(n.height*d));const u=m.getContext("2d");o==="image/jpeg"&&(u.fillStyle="#ffffff",u.fillRect(0,0,m.width,m.height)),u.drawImage(n,0,0,m.width,m.height);const h=m.toDataURL(o,p);if(h.length<=45e3){r=h;break}}if(!r){this.toast("Logo terlalu kompleks untuk disimpan. Gunakan gambar yang lebih sederhana.","error");return}this.state.ownerLogoLockUntil=Date.now()+2e4,MockStore.centralDB.ownerConfig.platformLogoDataUrl=r,this.persistSaaSState(),this.applyPlatformBranding(),this.updateShellBranding();const l=document.getElementById("owner-logo-preview-box");if(l&&(l.innerHTML=`<img src="${Security.safeImgSrc(r)}" class="w-full h-full object-contain" />`),IS_PREVIEW)this.toast("Logo platform berhasil diperbarui.","success");else try{await this.apiCall("saveOwnerConfig","central",{platformLogoDataUrl:r}),this.toast("Logo platform berhasil disimpan permanen.","success")}catch(c){this.toast("Logo tampil lokal tetapi gagal disimpan ke server: "+c.message,"error")}},n.onerror=()=>this.toast("File gambar tidak dapat dibaca.","error"),n.src=s.target.result},e.readAsDataURL(t)},changePasswordCardHtml(){return`
          <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 max-w-2xl space-y-3 mt-6">
            <h3 class="text-sm font-extrabold text-slate-900">Ganti Kata Sandi Akun</h3>
            <p class="text-[11px] text-slate-500">Minimal 8 karakter, kombinasi huruf dan angka. Setelah diganti, semua sesi login lama otomatis berakhir.</p>
            <form onsubmit="App.submitChangePassword(event)" class="space-y-3 text-xs">
              <input type="password" name="oldPassword" required autocomplete="current-password" placeholder="Kata sandi saat ini" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
              <input type="password" name="newPassword" required minlength="8" autocomplete="new-password" placeholder="Kata sandi baru" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
              <input type="password" name="confirmPassword" required minlength="8" autocomplete="new-password" placeholder="Ulangi kata sandi baru" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
              <button type="submit" class="px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-blue-700 text-white text-xs font-extrabold">Ganti Kata Sandi</button>
            </form>
          </div>`},async submitChangePassword(a){if(a.preventDefault(),IS_PREVIEW){this.toast("Ganti kata sandi hanya aktif pada mode produksi (terhubung server).","info");return}const t=new FormData(a.target),e=String(t.get("oldPassword")||""),s=String(t.get("newPassword")||""),n=String(t.get("confirmPassword")||""),r=Security.validatePassword(s);if(r){this.toast(r,"error");return}if(s!==n){this.toast("Konfirmasi kata sandi baru tidak sama.","error");return}try{await this.apiCall("changePassword","auth",{oldPassword:e,newPassword:s}),a.target.reset(),this.toast("Kata sandi berhasil diganti. Silakan login kembali dengan sandi baru.","success"),setTimeout(()=>this.logout(),1500)}catch(i){this.toast(i.message,"error")}},confirmLogout(){const a=this.state.session,t=a?Security.escapeHtml(a.fullName||a.username||"Pengguna"):"Pengguna",e=a?Security.escapeHtml(a.role||""):"";this.openModal("Keluar dari Aplikasi",`
          <div class="flex items-start gap-3 text-sm text-slate-600">
            <div class="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0"><i data-lucide="log-out" class="w-5 h-5"></i></div>
            <div>
              <p class="font-bold text-slate-900">Yakin ingin keluar?</p>
              <p class="text-xs mt-1">Akun <strong>${t}</strong>${e?" ("+e+")":""} akan keluar dari perangkat ini. Perubahan yang belum tersinkron akan dikirim ke server terlebih dahulu.</p>
            </div>
          </div>`,`<button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">Batal</button>
           <button type="button" id="confirm-logout-btn" onclick="App.performLogout()" class="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Ya, Keluar</button>`,"max-w-md")},performLogout(){this.closeModal(),this.logout(),this.toast("Anda telah keluar. Sampai jumpa!","success")},isGoogleClientConfigured(){const a=String(ClientGoogleOAuth.getClientId()||"");return/^[0-9A-Za-z._-]+\.apps\.googleusercontent\.com$/.test(a)&&a.indexOf("GANTI_")!==0},initGoogleLogin(){const a=document.getElementById("google-login-section"),t=document.getElementById("google-login-btn");if(!a||!t)return;if(IS_PREVIEW){a.classList.remove("hidden"),t.innerHTML='<button type="button" disabled class="px-5 py-2.5 rounded-full border border-slate-200 bg-slate-50 text-slate-400 text-xs font-bold cursor-not-allowed">Masuk dengan Google (aktif di mode produksi)</button>';return}if(!this.isGoogleClientConfigured()){a.classList.add("hidden");return}a.classList.remove("hidden");const e=ClientGoogleOAuth.getClientId(),s=n=>{if(window.google&&google.accounts&&google.accounts.id){this._gisClientId!==e&&(google.accounts.id.initialize({client_id:e,callback:r=>App.handleGoogleCredential(r),auto_select:!1,cancel_on_tap_outside:!0}),this._gisClientId=e),t.innerHTML="",google.accounts.id.renderButton(t,{theme:"outline",size:"large",shape:"pill",text:"signin_with",locale:"id",width:Math.min(360,Math.max(240,t.offsetWidth||320))});return}n<40?setTimeout(()=>s(n+1),300):t.innerHTML='<p class="text-[11px] text-rose-500">Layanan Google tidak dapat dimuat. Periksa koneksi internet.</p>'};s(0)},async handleGoogleCredential(a){if(IS_PREVIEW||!a||!a.credential||this.state.isLoggingInClient)return;this.state.isLoggingInClient=!0;const t=document.getElementById("google-login-hint");t&&(t.textContent="Memverifikasi akun Google Anda...");try{const e=document.getElementById("login-tenant"),s=Security.sanitizeInput(e?e.value:"").trim(),n=await this.apiCall("authenticateGoogle","auth",{idToken:a.credential,tenantId:s});this.completeClientLogin(n.data,"Google")}catch(e){this.toast(e.message,"error")}finally{this.state.isLoggingInClient=!1,t&&(t.textContent="Masuk dengan akun Google yang emailnya terdaftar pada sekolah Anda.")}},completeClientLogin(a,t){this.state.session=Object.assign({},a),this.state.tenantStateLoaded=!1;const e=this.getActiveTenantMeta();e&&this.showDetectedTenantCard(e),this.persistSaaSState(),sessionStorage.setItem("BID_SD_SESSION",JSON.stringify(this.state.session)),this.toast(`Login${t?" "+t:""} berhasil! Terhubung ke Spreadsheet ${this.state.session.dbCode}.`,"success"),this.enterApp(),this.syncActiveTenantFromGAS()},logout(){if(this.flushPush(),clearTimeout(this._persistTimer),this._persistTimer=null,this.state.session=null,setTimeout(()=>this.initGoogleLogin(),50),this.state.currentRoute="dashboard",this.state.tenantStateLoaded=!1,this._resolveCache={},sessionStorage.removeItem("BID_SD_SESSION"),!IS_PREVIEW){MockStore.tenantDatabases={};try{sessionStorage.removeItem("BID_SAAS_TENANT_DBS_S")}catch{}try{ClientGoogleOAuth.accessToken&&window.google&&google.accounts&&google.accounts.oauth2&&google.accounts.oauth2.revoke(ClientGoogleOAuth.accessToken,()=>{}),ClientGoogleOAuth.accessToken=null,ClientGoogleOAuth.tokenExpiresAt=0}catch{}}document.getElementById("app-shell")?.classList.add("hidden"),document.getElementById("login-view")?.classList.remove("hidden"),this.clearAllAuthInputs(),this.renderIcons()},updateShellBranding(){const a=this.state.session;if(!a)return;const t=a.role==="SaaS Super Admin",e=document.getElementById("sidebar-brand-logo-box"),s=document.getElementById("sidebar-brand-title"),n=document.getElementById("sidebar-tenant-npsn"),r=document.getElementById("sidebar-db-label"),i=document.getElementById("sidebar-db-code"),l=document.getElementById("sidebar-school-name"),c=document.getElementById("topbar-ay-box"),o=document.getElementById("mobile-bottom-nav");if(t){const u=MockStore.centralDB.ownerConfig;s&&(s.textContent=u.platformName||"BUKU INDUK SAAS"),n&&(n.textContent="Superadmin Portal"),r&&(r.textContent="Central Owner DB"),i&&(i.textContent="MASTER_SAAS_CENTRAL_DB"),l&&(l.textContent=u.ownerName||"Owner SaaS Buku Induk"),c?.classList.add("hidden"),o?.classList.add("hidden"),e&&(u.platformLogoDataUrl?(e.className="w-10 h-10 flex items-center justify-center overflow-hidden shrink-0",e.innerHTML=`<img src="${Security.safeImgSrc(u.platformLogoDataUrl)}" alt="Logo" class="w-full h-full object-contain" />`):(e.className="w-10 h-10 rounded-xl bg-yellow-400 text-slate-900 flex items-center justify-center shadow-md overflow-hidden shrink-0",e.innerHTML='<i data-lucide="crown" class="w-5 h-5"></i>'))}else{const u=this.getActiveTenantDB(),h=this.getActiveTenantMeta(),g=u?u.profile:{},v=g.logoLeftDataUrl||"";s&&(s.textContent=g.tenantName||(h?h.tenantName:"BukuIndukSD")),n&&(n.textContent=`NPSN: ${g.schoolNPSN||(h?h.schoolNPSN:"-")}`),r&&(r.textContent="Client-Owned Storage"),i&&(i.textContent=a.dbCode||(h?h.dbCode:"db_client")),l&&(l.textContent=g.schoolName||(h?h.schoolName:"-")),c?.classList.remove("hidden"),o?.classList.remove("hidden"),this.populateAcademicYearFilter(),e&&(v?(e.className="w-10 h-10 flex items-center justify-center overflow-hidden shrink-0",e.innerHTML=`<img src="${Security.safeImgSrc(v)}" alt="Logo Sekolah" class="w-full h-full object-contain" />`):(e.className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md overflow-hidden shrink-0",e.innerHTML='<i data-lucide="graduation-cap" class="w-5 h-5"></i>'))}const p=document.getElementById("topbar-user-avatar"),d=document.getElementById("topbar-user-name"),m=document.getElementById("topbar-user-role");p&&(p.textContent=String(a.fullName||"AD").slice(0,2).toUpperCase()),d&&(d.textContent=a.fullName||a.username),m&&(m.textContent=a.role)},enterApp(){document.getElementById("login-view")?.classList.add("hidden"),document.getElementById("app-shell")?.classList.remove("hidden"),this.updateShellBranding(),ClientGoogleOAuth.updateTopbarIndicator(),this.renderSidebar(),this.navigate("dashboard")},toggleMobileSidebar(a){const t=document.getElementById("app-sidebar"),e=document.getElementById("sidebar-backdrop");!t||!e||(a?(t.classList.remove("-translate-x-full"),e.classList.remove("hidden")):(t.classList.add("-translate-x-full"),e.classList.add("hidden")))},renderSidebar(){const a=document.getElementById("sidebar-nav");if(!a||!this.state.session)return;const t=RBAC_MATRIX[this.state.session.role]||["dashboard"],e=this.state.session.role==="SaaS Super Admin",s=this.getActiveTenantDB(),n=Object.values(MockStore.centralDB.tenants).filter(o=>o.isNewRegistration||o.tenantStatus==="PENDING_VERIFICATION").length,r=s?(s.transfers||[]).filter(o=>o.status==="PENDING_APPROVAL").length:0,i=s?(s.graduationCandidates||[]).length:0,l=document.getElementById("approval-badge-count");l&&(l.textContent=e?n:r+i);const c={newTenantsNotif:n,pendingTransfers:r,graduationCandidates:i};a.innerHTML=MENU_DEFINITIONS.filter(o=>t.includes(o.id)).map(o=>{const p=this.state.currentRoute===o.id,d=o.badgeKey&&c[o.badgeKey]||0;return`
              <button onclick="App.navigate('${o.id}')" class="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${p?"bg-blue-600 text-white shadow-md shadow-blue-600/25":"text-slate-300 hover:bg-white/10 hover:text-white"}">
                <span class="flex items-center gap-3 truncate">
                  <i data-lucide="${o.icon}" class="w-4 h-4 shrink-0 ${p?"text-yellow-300":"text-blue-300"}"></i>
                  <span class="truncate">${Security.escapeHtml(o.label)}</span>
                </span>
                ${d>0?`<span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${p?"bg-yellow-400 text-slate-900":"bg-amber-400 text-slate-900"}">${d}</span>`:""}
              </button>
            `}).join(""),this.renderIcons()},navigate(a){if(!this.state.session)return;if(!(RBAC_MATRIX[this.state.session.role]||["dashboard"]).includes(a)){this.toast("Akses ditolak untuk peran Anda.","error");return}this.state.currentRoute=a,this.toggleMobileSidebar(!1),this.renderSidebar();const e=document.getElementById("main-content");if(e){switch(a){case"dashboard":this.renderDashboard(e);break;case"tenants":this.renderTenantsModule(e);break;case"students":this.renderStudentsModule(e);break;case"buku-induk":this.renderBukuIndukModule(e);break;case"academic":this.renderAcademicModule(e);break;case"grades-achievements":this.renderGradesAchievementsModule(e);break;case"transfers":this.renderTransfersModule(e);break;case"graduations":this.renderGraduationsModule(e);break;case"archives":this.renderArchivesModule(e);break;case"reports":this.renderReportsModule(e);break;case"master":this.renderMasterModule(e);break;case"settings":this.renderSettingsModule(e);break;default:this.renderDashboard(e)}this.renderIcons()}},handleNotificationClick(){this.state.session&&(this.state.session.role==="SaaS Super Admin"?this.navigate("tenants"):this.navigate("transfers"))},nisCohortKey(a){const t=String(a||"").trim().match(/^(\d{4})/);return t?t[1]:"0000"},compareStudentsByNis(a,t){const e=this.nisCohortKey(a.nis),s=this.nisCohortKey(t.nis);if(e!==s)return e<s?1:-1;const n=String(a.fullName||"").localeCompare(String(t.fullName||""),"id",{sensitivity:"base"});return n!==0?n:String(a.nis||"").localeCompare(String(t.nis||""))},sortStudentsByNis(a){return(a||[]).slice().sort((t,e)=>this.compareStudentsByNis(t,e))},studentLevel(a){const t=Number(a.currentLevel)||parseInt(String(a.classroom||"").charAt(0),10);return t>=1&&t<=6?t:0},ensureXlsx(a){if(typeof XLSX<"u"){a();return}this._xlsxLoading||(this._xlsxLoading=new Promise((t,e)=>{const s=document.createElement("script");s.src="https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js",s.onload=t,s.onerror=()=>{this._xlsxLoading=null,e(new Error("load"))},document.head.appendChild(s)})),this.toast("Menyiapkan modul Excel...","info"),this._xlsxLoading.then(a).catch(()=>this.toast("Modul Excel gagal dimuat. Periksa koneksi internet.","error"))},handleGlobalSearch(a){clearTimeout(this._searchTimer),this._searchTimer=setTimeout(()=>this.runGlobalSearch(a),160)},setStudentPage(a){this.state.studentPage=Math.max(1,Number(a)||1);const t=document.getElementById("main-content");t&&(this.renderStudentsModule(t),this.renderIcons())},runGlobalSearch(a){this.state.searchQuery=String(a||"").trim(),this.state.session&&this.state.session.role!=="SaaS Super Admin"&&(this.state.currentRoute!=="students"&&this.state.searchQuery.length>=2?this.navigate("students"):this.state.currentRoute==="students"&&this.navigate("students"))},changeAcademicYear(a){this.state.academicYear=a,this.toast(`Filter Tahun Ajaran diubah ke ${a}`,"info"),this.navigate(this.state.currentRoute)},async apiCall(a,t,e={}){this.netStart();try{return await this.apiCallCore(a,t,e)}finally{this.netEnd()}},async apiCallCore(a,t,e={}){if(IS_PREVIEW)return{success:!0,data:null};if(!GAS_API_URL||GAS_API_URL.includes("GANTI_DENGAN_DEPLOYMENT_ID"))throw new Error("GAS_API_URL belum diisi URL Web App Google Apps Script Anda.");const s=this.state.session?this.state.session.sessionToken:"",n=new AbortController,r=setTimeout(()=>n.abort(),6e4);let i;try{i=await fetch(GAS_API_URL,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({action:a,resource:t,sessionToken:s,payload:e,origin:location.origin}),signal:n.signal})}catch(c){throw new Error(c&&c.name==="AbortError"?"Server tidak merespons (waktu habis). Coba lagi.":"Tidak dapat terhubung ke server. Periksa koneksi internet Anda.")}finally{clearTimeout(r)}let l;try{l=await i.json()}catch{throw new Error("Respons server tidak valid.")}if(!l||!l.success){const c=l&&l.message||"Gagal memproses permintaan ke server Google Apps Script.";throw this.state.session&&a!=="authenticateUser"&&/Sesi login telah berakhir|Token sesi|Tanda tangan digital|Format token|Isi token|TENANT_SUSPENDED|TENANT_INACTIVE|Sesi tidak/.test(c)&&setTimeout(()=>{this.toast(c.replace(/^TENANT_[A-Z]+:\s*/,""),"error"),this.logout()},0),new Error(c)}return l},async syncActiveTenantFromGAS(){if(IS_PREVIEW||!this.state.session||this.state.session.role==="SaaS Super Admin")return;const a=this.state.session.tenantId;try{let t=null,e=!1;if(ClientGoogleOAuth.hasValidToken()){const n=await ClientGoogleOAuth.loadStateFromClientSpreadsheet();n&&(t=n,e=!0)}if(!e){const n=await this.apiCall("loadTenantFullState","tenant_sync",{});t=n&&n.data&&n.data.tenantState?n.data.tenantState:null}const s=this.getActiveTenantDB();MockStore.tenantDatabases[a]=Object.assign({},s,t||{}),MockStore.tenantDatabases[a].users=[],this.state.tenantStateLoaded=!0,this.persistSaaSState(),this.updateShellBranding(),this.renderSidebar(),this.navigate(this.state.currentRoute)}catch(t){this.toast("Gagal memuat data sekolah dari server: "+t.message+" \u2014 perubahan tidak akan disimpan sebelum data berhasil dimuat.","error")}},pushActiveTenantToGAS(a=!1){return IS_PREVIEW?Promise.resolve():a?(clearTimeout(this._pushTimer),this._pushTimer=null,this._runPush()):new Promise(t=>{this._pushResolvers=this._pushResolvers||[],this._pushResolvers.push(t),clearTimeout(this._pushTimer),this._pushTimer=setTimeout(()=>{this._pushTimer=null,this._runPush()},1500)})},flushPush(){this._pushTimer&&(clearTimeout(this._pushTimer),this._pushTimer=null,this._runPush())},async _runPush(){const a=this._pushResolvers||[];if(this._pushResolvers=[],this._pushing){this._pushAgain=!0,a.forEach(t=>t());return}this._pushing=!0;try{await this._pushNow()}finally{this._pushing=!1,a.forEach(t=>t()),this._pushAgain&&(this._pushAgain=!1,this.pushActiveTenantToGAS())}},async _pushNow(){if(!(IS_PREVIEW||!this.state.session||this.state.session.role==="SaaS Super Admin")){if(!this.state.tenantStateLoaded){this.toast("Data sekolah belum berhasil dimuat dari server, perubahan belum disinkronkan. Muat ulang halaman.","error");return}try{const a=this.getActiveTenantDB();if(!a||ClientGoogleOAuth.hasValidToken()&&await ClientGoogleOAuth.syncStateToClientSpreadsheet())return;await this.apiCall("syncTenantFullState","tenant_sync",{tenantState:Security.stripSensitiveState(a)})}catch(a){this.toast("Gagal menyinkronkan ke Google Spreadsheet: "+a.message,"error")}}},renderDashboard(a){if(this.state.session.role==="SaaS Super Admin"){this.renderOwnerDashboard(a);return}const t=this.getActiveTenantDB(),e=this.getActiveTenantMeta();if(!t)return;const n=(t.students||[]).filter(o=>o.status!=="MUTASI KELUAR"&&o.status!=="LULUS"),r=n.filter(o=>o.gender==="L").length,i=n.filter(o=>o.gender==="P").length,l=(t.transfers||[]).filter(o=>o.status==="PENDING_APPROVAL").length,c=(t.alumni||[]).length;a.innerHTML=`
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <span class="px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-[11px] font-extrabold uppercase tracking-wider">Workspace Sekolah \u2022 ${Security.escapeHtml(e?e.dbCode:"db_client")}</span>
              <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">${Security.escapeHtml(t.profile.schoolName)}</h1>
              <p class="text-xs sm:text-sm text-slate-500">NPSN: <strong>${Security.escapeHtml(t.profile.schoolNPSN)}</strong> \u2022 Tahun Ajaran Aktif: <strong>${Security.escapeHtml(this.state.academicYear)}</strong></p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button onclick="App.openStudentFormModal()" class="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center gap-2">
                <i data-lucide="user-plus" class="w-4 h-4"></i>
                <span>+ Tambah Peserta Didik</span>
              </button>
              <button onclick="App.navigate('buku-induk')" class="px-4 py-2.5 rounded-xl bg-navy-900 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-2">
                <i data-lucide="book-open" class="w-4 h-4 text-yellow-400"></i>
                <span>Buka Buku Induk</span>
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 flex items-center justify-between">
              <div>
                <div class="text-xs font-bold text-slate-400 uppercase">Peserta Didik Aktif</div>
                <div class="text-3xl font-extrabold text-slate-900 mt-1">${n.length}</div>
                <div class="text-[11px] text-emerald-600 font-semibold mt-1">L: ${r} \u2022 P: ${i}</div>
              </div>
              <div class="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center"><i data-lucide="users" class="w-6 h-6"></i></div>
            </div>
            <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 flex items-center justify-between">
              <div>
                <div class="text-xs font-bold text-slate-400 uppercase">Rombongan Belajar</div>
                <div class="text-3xl font-extrabold text-slate-900 mt-1">${(t.masterData.classrooms||[]).length}</div>
                <div class="text-[11px] text-blue-600 font-semibold mt-1">Kelas 1 s.d. Kelas 6</div>
              </div>
              <div class="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center"><i data-lucide="layers" class="w-6 h-6"></i></div>
            </div>
            <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 flex items-center justify-between">
              <div>
                <div class="text-xs font-bold text-slate-400 uppercase">Mutasi Menunggu</div>
                <div class="text-3xl font-extrabold text-slate-900 mt-1">${l}</div>
                <div class="text-[11px] text-amber-600 font-semibold mt-1">Mutasi Masuk &amp; Keluar</div>
              </div>
              <div class="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center"><i data-lucide="arrow-left-right" class="w-6 h-6"></i></div>
            </div>
            <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 flex items-center justify-between">
              <div>
                <div class="text-xs font-bold text-slate-400 uppercase">Lulusan &amp; Alumni</div>
                <div class="text-3xl font-extrabold text-slate-900 mt-1">${c}</div>
                <div class="text-[11px] text-indigo-600 font-semibold mt-1">Tercatat di Buku Induk</div>
              </div>
              <div class="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><i data-lucide="graduation-cap" class="w-6 h-6"></i></div>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div class="lg:col-span-7 bg-white p-6 rounded-3xl shadow-soft border border-slate-100">
              <h3 class="text-sm font-extrabold text-slate-900 mb-4">Sebaran Peserta Didik per Tingkat Kelas</h3>
              <div class="h-64"><canvas id="students-level-chart"></canvas></div>
            </div>
            <div class="lg:col-span-5 bg-white p-6 rounded-3xl shadow-soft border border-slate-100 flex flex-col justify-between">
              <div>
                <h3 class="text-sm font-extrabold text-slate-900 mb-3">Akses Cepat Modul Utama</h3>
                <div class="grid grid-cols-2 gap-2.5 text-xs">
                  <button onclick="App.navigate('students')" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/70 text-left font-bold text-slate-800">1. Data Peserta Didik</button>
                  <button onclick="App.navigate('grades-achievements')" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/70 text-left font-bold text-slate-800">2. Nilai &amp; Prestasi</button>
                  <button onclick="App.navigate('transfers')" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/70 text-left font-bold text-slate-800">3. Mutasi Siswa</button>
                  <button onclick="App.navigate('archives')" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/70 text-left font-bold text-slate-800">4. Arsip Google Drive</button>
                  <button onclick="App.navigate('graduations')" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/70 text-left font-bold text-slate-800">5. Kelulusan &amp; SKL</button>
                  <button onclick="App.navigate('reports')" class="p-3.5 rounded-2xl bg-slate-50 hover:bg-blue-50 border border-slate-200/70 text-left font-bold text-slate-800">6. Cetak Laporan A4</button>
                </div>
              </div>
              <div class="mt-4 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900">
                <strong>Isolasi Database Aktif:</strong> Seluruh data tersimpan pada database terpisah milik sekolah Anda.
              </div>
            </div>
          </div>
        `,typeof Chart>"u"&&this.ensureChart(()=>{this.state.currentRoute==="dashboard"&&this.navigate("dashboard")}),setTimeout(()=>{const o=document.getElementById("students-level-chart");if(o&&typeof Chart<"u"){this.state.chartInstance&&this.state.chartInstance.destroy();const p=[1,2,3,4,5,6].map(d=>n.filter(m=>Number(m.currentLevel)===d).length);this.state.chartInstance=new Chart(o,{type:"bar",data:{labels:["Kelas 1","Kelas 2","Kelas 3","Kelas 4","Kelas 5","Kelas 6"],datasets:[{label:"Jumlah Siswa Aktif",data:p,backgroundColor:"#2563EB",borderRadius:10}]},options:{responsive:!0,maintainAspectRatio:!1,plugins:{legend:{display:!1}}}})}},40)},renderOwnerDashboard(a){const t=Object.values(MockStore.centralDB.tenants),e=t.filter(r=>r.tenantStatus==="ACTIVE").length,s=t.filter(r=>r.tenantStatus==="PENDING_VERIFICATION").length,n=t.filter(r=>r.tenantStatus==="SUSPENDED").length;a.innerHTML=`
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span class="px-3 py-1 rounded-full bg-yellow-400 text-slate-900 text-[11px] font-extrabold uppercase tracking-wider">SaaS Super Admin Portal</span>
              <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">Dashboard Kendali Owner SaaS</h1>
              <p class="text-xs sm:text-sm text-slate-500">Pemantauan lisensi klien, aktivasi pendaftaran baru &amp; konfigurasi platform terpusat.</p>
            </div>
            <button onclick="App.navigate('tenants')" class="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-lg flex items-center gap-2">
              <i data-lucide="server" class="w-4 h-4"></i>
              <span>Kelola Lisensi &amp; Aktivasi Klien</span>
            </button>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div class="card-3d-soft p-5">
              <div class="text-xs font-bold text-slate-400 uppercase">Total Sekolah Terdaftar</div>
              <div class="text-3xl font-extrabold text-slate-900 mt-2">${t.length}</div>
              <div class="text-[11px] text-blue-600 font-semibold mt-1">Database Terisolasi Per Klien</div>
            </div>
            <div class="card-3d-soft p-5">
              <div class="text-xs font-bold text-slate-400 uppercase">Lisensi Aktif</div>
              <div class="text-3xl font-extrabold text-emerald-600 mt-2">${e}</div>
              <div class="text-[11px] text-slate-500 mt-1">Paket Lifetime Berjalan</div>
            </div>
            <div class="card-3d-soft p-5">
              <div class="text-xs font-bold text-slate-400 uppercase">Menunggu Aktivasi</div>
              <div class="text-3xl font-extrabold text-amber-600 mt-2">${s}</div>
              <div class="text-[11px] text-amber-700 font-semibold mt-1">Perlu Verifikasi Owner</div>
            </div>
            <div class="card-3d-soft p-5">
              <div class="text-xs font-bold text-slate-400 uppercase">Ditangguhkan</div>
              <div class="text-3xl font-extrabold text-rose-600 mt-2">${n}</div>
              <div class="text-[11px] text-slate-500 mt-1">Akses Diblokir Sementara</div>
            </div>
          </div>

          <div class="card-3d-soft p-6">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-extrabold text-slate-900">Pendaftaran Klien Terbaru</h3>
              <button onclick="App.navigate('tenants')" class="text-xs font-bold text-blue-600 hover:underline">Lihat Semua Klien \u2192</button>
            </div>
            <div class="space-y-2.5">
              ${t.length===0?'<p class="text-xs text-slate-400">Belum ada klien terdaftar.</p>':t.slice().reverse().slice(0,5).map(r=>`
                <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div class="font-extrabold text-xs sm:text-sm text-slate-900">${Security.escapeHtml(r.schoolName)}</div>
                    <div class="text-[11px] text-slate-500">NPSN: ${Security.escapeHtml(r.schoolNPSN)} \u2022 DB: <span class="font-mono text-blue-700">${Security.escapeHtml(r.dbCode)}</span> \u2022 Email: ${Security.escapeHtml(r.email)}</div>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-1 rounded-full text-[10px] font-extrabold ${r.tenantStatus==="ACTIVE"?"bg-emerald-100 text-emerald-700":r.tenantStatus==="SUSPENDED"?"bg-rose-100 text-rose-700":"bg-amber-100 text-amber-800"}">${Security.escapeHtml(r.tenantStatus)}</span>
                    ${r.tenantStatus!=="ACTIVE"?`<button onclick="App.openTenantOwnerControlModal(${Security.jsArg(r.tenantId)})" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-bold">Aktivasi</button>`:""}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `},renderTenantsModule(a){const t=Object.values(MockStore.centralDB.tenants);a.innerHTML=`
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Pemetaan Database &amp; Lisensi Klien</h1>
              <p class="text-xs sm:text-sm text-slate-500">Verifikasi pendaftar baru, aktifkan lisensi, reset sandi klien, atau kelola status tenant.</p>
            </div>
            <button onclick="App.syncTenantsFromCentralDB(false)" class="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2">
              <i data-lucide="refresh-cw" class="w-4 h-4"></i>
              <span>Sinkronkan Daftar Klien</span>
            </button>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
            ${t.length===0?'<div class="col-span-2 bg-white p-10 rounded-3xl text-center text-slate-400 text-xs">Belum ada klien terdaftar.</div>':t.slice().reverse().map(e=>`
              <div class="card-3d-soft p-5 flex flex-col justify-between gap-4">
                <div class="space-y-2">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${e.tenantStatus==="ACTIVE"?"bg-emerald-100 text-emerald-700":e.tenantStatus==="SUSPENDED"?"bg-rose-100 text-rose-700":"bg-amber-100 text-amber-800"}">${Security.escapeHtml(e.tenantStatus)}</span>
                      <h3 class="text-base font-extrabold text-slate-900 mt-1">${Security.escapeHtml(e.schoolName)}</h3>
                    </div>
                    <span class="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg">${Security.escapeHtml(e.dbCode)}</span>
                  </div>
                  <div class="text-xs text-slate-600 space-y-1">
                    <div>NPSN: <strong>${Security.escapeHtml(e.schoolNPSN)}</strong> \u2022 PIC: <strong>${Security.escapeHtml(e.adminName||"-")}</strong></div>
                    <div>Email Login: <strong>${Security.escapeHtml(e.email)}</strong></div>
                    <div>WhatsApp PIC: <strong>${Security.escapeHtml(e.whatsapp||"-")}</strong></div>
                    <div class="pt-1 flex flex-wrap items-center gap-1.5">
                      <span class="px-2 py-0.5 rounded-md text-[10px] font-extrabold ${e.ownershipMode==="CLIENT_OWNED_VERIFIED"?"bg-emerald-100 text-emerald-800":"bg-amber-100 text-amber-800"}">
                        ${e.ownershipMode==="CLIENT_OWNED_VERIFIED"?"DB 100% MILIK CLIENT":"DB SEMENTARA DI DRIVE OWNER"}
                      </span>
                    </div>
                    <div class="text-[11px] text-slate-500">Catatan: ${Security.escapeHtml(e.paymentNotes||"-")}</div>
                  </div>
                </div>
                <div class="pt-3 border-t border-slate-100 flex flex-wrap gap-2">
                  <button onclick="App.openTenantOwnerControlModal(${Security.jsArg(e.tenantId)})" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
                    ${e.tenantStatus==="ACTIVE"?"Kelola Lisensi":"Konfirmasi & Aktivasi"}
                  </button>
                  <button onclick="App.openResetClientPasswordModal(${Security.jsArg(e.tenantId)})" class="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold">Reset Sandi</button>
                  <button onclick="App.purgeTempStorageForTenant(${Security.jsArg(e.tenantId)})" class="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-blue-700 text-xs font-bold">Bersihkan Temp Drive</button>
                  <button onclick="App.toggleSuspendTenant(${Security.jsArg(e.tenantId)})" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold">
                    ${e.tenantStatus==="SUSPENDED"?"Pulihkan":"Suspend"}
                  </button>
                  <button onclick="App.confirmDeleteTenant(${Security.jsArg(e.tenantId)})" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold">Hapus</button>
                </div>
              </div>
            `).join("")}
          </div>
        `},purgeTempStorageForTenant(a){const t=MockStore.centralDB.tenants[a];t&&(t.ownershipMode="OWNER_TEMP_PURGED",this.persistSaaSState(),this.toast(`Salinan sementara untuk ${t.schoolName} dibersihkan dari Google Drive Owner.`,"info"),this.navigate("tenants"),IS_PREVIEW||this.apiCall("purgeOwnerTempClientStorage","central",{tenantId:a}).catch(()=>{}))},openTenantOwnerControlModal(a){const t=MockStore.centralDB.tenants[a];if(!t)return;const e=`
          <form id="owner-activate-form" onsubmit="App.saveTenantOwnerControl(event, ${Security.jsArg(a)})" class="space-y-3">
            <div class="p-3.5 rounded-2xl bg-sky-50 border border-blue-200 text-xs">
              <div class="font-extrabold text-slate-900">${Security.escapeHtml(t.schoolName)}</div>
              <div class="text-slate-600">DB: <strong>${Security.escapeHtml(t.dbCode)}</strong> \u2022 Email: <strong>${Security.escapeHtml(t.email)}</strong></div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Status Lisensi Klien</label>
              <select name="tenantStatus" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold">
                <option value="ACTIVE" ${t.tenantStatus==="ACTIVE"?"selected":""}>ACTIVE (Aktifkan Akses Penuh)</option>
                <option value="PENDING_VERIFICATION" ${t.tenantStatus==="PENDING_VERIFICATION"?"selected":""}>PENDING_VERIFICATION</option>
                <option value="SUSPENDED" ${t.tenantStatus==="SUSPENDED"?"selected":""}>SUSPENDED (Tangguhkan)</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Catatan Pembayaran / Lisensi</label>
              <input type="text" name="paymentNotes" value="${Security.escapeHtml(t.paymentNotes||"Lunas Paket Lifetime")}" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            </div>
          </form>
        `;this.openModal("Kontrol Lisensi & Aktivasi Klien",e,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="submit" form="owner-activate-form" class="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">Simpan &amp; Kirim Balasan Aktivasi</button>
        `,"max-w-md")},async saveTenantOwnerControl(a,t){a.preventDefault();const e=MockStore.centralDB.tenants[t];if(!e)return;const s=new FormData(a.target),n=Security.sanitizeInput(s.get("tenantStatus")),r=Security.sanitizeInput(s.get("paymentNotes"));if(e.tenantStatus=n,e.paymentNotes=r,e.isNewRegistration=!1,n==="ACTIVE"?(e.paymentStatus="LUNAS",e.justActivatedByOwner=!0,e.activatedAt=new Date().toISOString()):n==="SUSPENDED"&&(e.paymentStatus="DITANGGUHKAN"),this.persistSaaSState(),this.closeModal(),this.toast(`Status lisensi ${e.schoolName} diperbarui menjadi ${n}.`,"success"),this.navigate("tenants"),!IS_PREVIEW)try{n==="ACTIVE"?await this.apiCall("approveAndProvisionTenant","central",{tenantId:t,paymentNotes:r,ownerWhatsapp:MockStore.centralDB.ownerConfig.ownerWhatsapp}):n==="SUSPENDED"&&await this.apiCall("suspendTenant","central",{tenantId:t}),await this.syncTenantsFromCentralDB(!1)}catch(i){this.toast("Gagal menyinkronkan status ke Central DB: "+i.message,"error")}},async toggleSuspendTenant(a){const t=MockStore.centralDB.tenants[a];if(!t)return;const e=t.tenantStatus==="SUSPENDED"?"ACTIVE":"SUSPENDED";if(t.tenantStatus=e,t.paymentStatus=e==="SUSPENDED"?"DITANGGUHKAN":"LUNAS",this.persistSaaSState(),this.toast(`Status ${t.schoolName} diubah menjadi ${e}.`,"info"),this.navigate("tenants"),!IS_PREVIEW)try{e==="SUSPENDED"?await this.apiCall("suspendTenant","central",{tenantId:a}):await this.apiCall("approveAndProvisionTenant","central",{tenantId:a,paymentNotes:t.paymentNotes||"Diaktifkan kembali oleh Owner",ownerWhatsapp:MockStore.centralDB.ownerConfig.ownerWhatsapp}),await this.syncTenantsFromCentralDB(!1)}catch(s){this.toast("Gagal mengubah status di Central DB: "+s.message,"error")}},openResetClientPasswordModal(a){const t=MockStore.centralDB.tenants[a];if(!t)return;const e=`
          <form id="reset-client-pwd-form" onsubmit="App.submitResetClientPassword(event, ${Security.jsArg(a)})" class="space-y-3">
            <p class="text-xs text-slate-600">Reset sandi untuk akun admin <strong>${Security.escapeHtml(t.email)}</strong> (${Security.escapeHtml(t.schoolName)}).</p>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Kata Sandi Baru *</label>
              <input type="password" name="newPassword" required minlength="8" placeholder="Min. 8 karakter, huruf + angka" autocomplete="off" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            </div>
          </form>
        `;this.openModal("Reset Kata Sandi Klien",e,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="submit" form="reset-client-pwd-form" class="px-5 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold">Simpan Sandi Baru</button>
        `,"max-w-md")},async submitResetClientPassword(a,t){a.preventDefault();const e=new FormData(a.target).get("newPassword"),s=MockStore.tenantDatabases[t];if(s&&s.users&&s.users.length>0&&(s.users[0].password=e,delete s.users[0]._verifiedSessionToken),this.persistSaaSState(),this.closeModal(),this.toast("Kata sandi admin klien berhasil direset.","success"),!IS_PREVIEW)try{await this.apiCall("resetClientPassword","central",{tenantId:t,newPassword:e})}catch(n){this.toast("Gagal mereset sandi di Central DB: "+n.message,"error")}},confirmDeleteTenant(a){const t=MockStore.centralDB.tenants[a];if(!t)return;const e=`<p class="text-xs text-slate-700">Yakin ingin menghapus lisensi <strong>${Security.escapeHtml(t.schoolName)}</strong> (${Security.escapeHtml(t.dbCode)}) secara permanen? Akun klien tidak akan bisa login lagi.</p>`,s=`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="button" onclick="App.executeDeleteTenant(${Security.jsArg(a)})" class="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold">Ya, Hapus Permanen</button>
        `;this.openModal("Konfirmasi Hapus Klien",e,s,"max-w-md")},async executeDeleteTenant(a){if(this.markTenantDeletedLocally(a),delete MockStore.centralDB.tenants[a],delete MockStore.tenantDatabases[a],this.persistSaaSState(),this.populateTenantDropdown(),this.closeModal(),this.toast("Tenant klien berhasil dihapus 100% dari sistem.","info"),this.navigate("tenants"),!IS_PREVIEW)try{await this.apiCall("deleteTenant","central",{tenantId:a}),await this.syncTenantsFromCentralDB(!1)}catch(t){this.toast("Gagal menghapus dari Central DB: "+t.message,"error")}},renderStudentsModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=(this.state.searchQuery||"").toLowerCase(),s=(t.students||[]).filter(p=>!e||String(p.fullName).toLowerCase().includes(e)||String(p.nis).toLowerCase().includes(e)||String(p.nisn).toLowerCase().includes(e)||String(p.classroom).toLowerCase().includes(e));s.sort((p,d)=>this.compareStudentsByNis(p,d));const n=25,r=Math.max(1,Math.ceil(s.length/n));this.state.studentQueryKey!==e&&(this.state.studentPage=1,this.state.studentQueryKey=e);const i=Math.min(Math.max(1,this.state.studentPage||1),r);this.state.studentPage=i;const l=s.slice((i-1)*n,i*n),c=s.length===0?0:(i-1)*n+1,o=Math.min(i*n,s.length);a.innerHTML=`
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Data Peserta Didik (Standar DAPODIK)</h1>
              <p class="text-xs sm:text-sm text-slate-500">Kelola biodata lengkap 53 variabel DAPODIK, pas foto 3x4, dan impor/ekspor Excel.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button type="button" onclick="App.downloadStudentExcelTemplate()" class="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
                <i data-lucide="download" class="w-4 h-4"></i>
                <span>Template Excel DAPODIK</span>
              </button>
              <label class="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <i data-lucide="upload" class="w-4 h-4"></i>
                <span>Impor Excel Siswa</span>
                <input type="file" accept=".xlsx,.xls,.csv" onchange="App.handleImportStudentsExcel(event)" class="hidden" />
              </label>
              <button type="button" onclick="App.openStudentFormModal()" class="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center gap-1.5">
                <i data-lucide="user-plus" class="w-4 h-4"></i>
                <span>+ Tambah Siswa</span>
              </button>
            </div>
          </div>

          <div class="bg-white rounded-3xl shadow-soft border border-slate-100 overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-bold">
                  <tr>
                    <th class="px-4 py-3.5">NIS / NISN</th>
                    <th class="px-4 py-3.5">Nama Lengkap Peserta Didik</th>
                    <th class="px-4 py-3.5">L/P</th>
                    <th class="px-4 py-3.5">Kelas</th>
                    <th class="px-4 py-3.5">Nama Ibu Kandung</th>
                    <th class="px-4 py-3.5">Status</th>
                    <th class="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${s.length===0?`
                    <tr><td colspan="7" class="px-6 py-10 text-center text-slate-400">Belum ada data peserta didik yang sesuai pencarian.</td></tr>
                  `:l.map(p=>`
                    <tr class="hover:bg-slate-50/70">
                      <td class="px-4 py-3 font-mono font-bold text-blue-700">${Security.escapeHtml(p.nis)}<div class="text-[10px] text-slate-400">NISN: ${Security.escapeHtml(p.nisn)}</div></td>
                      <td class="px-4 py-3 font-extrabold text-slate-900">${Security.escapeHtml(p.fullName)}</td>
                      <td class="px-4 py-3">${Security.escapeHtml(p.gender)}</td>
                      <td class="px-4 py-3 font-bold text-blue-700">${Security.escapeHtml(p.classroom)}</td>
                      <td class="px-4 py-3">${Security.escapeHtml(p.family?.motherName||"-")}</td>
                      <td class="px-4 py-3"><span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${p.status==="MUTASI KELUAR"?"bg-rose-100 text-rose-700":p.status==="LULUS"?"bg-indigo-100 text-indigo-700":"bg-emerald-100 text-emerald-700"}">${Security.escapeHtml(p.status)}</span></td>
                      <td class="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        <button onclick="App.openStudentBukuInduk(${Security.jsArg(p.studentId)})" class="px-2.5 py-1 rounded-lg bg-sky-50 text-blue-700 font-bold">Buku Induk</button>
                        <button onclick="App.openStudentFormModal(${Security.jsArg(p.studentId)})" class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold">Edit</button>
                        <button onclick="App.deleteStudentRecord(${Security.jsArg(p.studentId)})" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 font-bold">Hapus</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
            <div class="px-4 py-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div>Menampilkan <strong>${c}\u2013${o}</strong> dari <strong>${s.length}</strong> peserta didik <span class="text-slate-400">\u2022 urut angkatan NIS terbaru\u2192lama, nama A\u2013Z</span></div>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="App.setStudentPage(${i-1})" ${i<=1?"disabled":""} class="px-3 py-1.5 rounded-lg border border-slate-200 font-bold ${i<=1?"opacity-40 cursor-not-allowed":"hover:bg-slate-50"}">\u2039 Sebelumnya</button>
                <span class="px-2 font-bold text-slate-700">Hal ${i} / ${r}</span>
                <button type="button" onclick="App.setStudentPage(${i+1})" ${i>=r?"disabled":""} class="px-3 py-1.5 rounded-lg border border-slate-200 font-bold ${i>=r?"opacity-40 cursor-not-allowed":"hover:bg-slate-50"}">Berikutnya \u203A</button>
              </div>
            </div>
          </div>
        `},activeAcademicYearName(a){const e=(a&&a.masterData&&a.masterData.academicYears||[]).find(s=>s.status==="AKTIF");return e&&e.name||this.state.academicYear||""},nisYearCode(a){const t=String(a||"").match(/(\d{4})\s*[\/\-]\s*(\d{4})/);if(t)return t[1].slice(-2)+t[2].slice(-2);const e=new Date().getFullYear();return String(e).slice(-2)+String(e+1).slice(-2)},isPindahanEntry(a){return/pindah|mutasi/i.test(String(a||""))},activeSemesterNumber(a){const e=(a&&a.masterData&&a.masterData.academicYears||[]).find(s=>s.status==="AKTIF");return e&&String(e.semester).toLowerCase()==="genap"?2:1},semesterNumberFromLabel(a,t){const e=String(a||"").toLowerCase();return e==="genap"?2:e==="ganjil"?1:this.activeSemesterNumber(t)},levelOfClassroom(a){const t=parseInt(String(a||"").trim().charAt(0),10);return t>=1&&t<=6?t:1},createNisAllocator(a,t){const e=this.nisYearCode(t||this.activeAcademicYearName(a)),s=(a.masterData&&a.masterData.nisSeqScope)==="KELAS"?"KELAS":"TAHUN",n=new Set;let r=0;const i={1:0,2:0,3:0,4:0,5:0,6:0},l=new RegExp("^"+e+"([1-6])(\\d{3})$"),c=m=>{const u=String(m).match(l);if(u){const h=parseInt(u[2],10);r=Math.max(r,h),i[u[1]]=Math.max(i[u[1]],h)}};(a.students||[]).forEach(m=>{const u=String(m.nis||"").trim();u&&(n.add(u),c(u))});const o=a.masterData&&a.masterData.nisCounters||{};r=Math.max(r,Number(o[e])||0);for(let m=1;m<=6;m++)i[m]=Math.max(i[m],Number(o[e+"-k"+m])||0);const p=m=>{const u=parseInt(m,10);return u>=1&&u<=6?u:1},d=m=>s==="KELAS"?i[p(m)]:r;return{ay:e,scope:s,taken:n,getMax(m){return d(m)},format(m,u){return e+String(p(m))+String(u).padStart(3,"0")},peek(m,u){let h=d(u)+1,g=this.format(u,h);for(;n.has(g);)h++,g=this.format(u,h);return{nis:g,seq:h}},take(m,u){const h=this.peek(m,u);return r=Math.max(r,h.seq),i[p(u)]=Math.max(i[p(u)],h.seq),n.add(h.nis),h.nis},register(m){const u=String(m||"").trim();u&&(n.add(u),c(u))},commit(){a.masterData=a.masterData||{},a.masterData.nisCounters=a.masterData.nisCounters||{},r>0&&(a.masterData.nisCounters[e]=r);for(let m=1;m<=6;m++)i[m]>0&&(a.masterData.nisCounters[e+"-k"+m]=i[m])}}},initialNisForForm(a,t){return t?t.nis||"":this.createNisAllocator(a).peek("BARU",1).nis},fillNisInput(){const a=this.getActiveTenantDB(),t=document.getElementById("student-nis-input"),e=document.getElementById("student-entry-type"),s=document.getElementById("student-classroom-select");if(!a||!t||!e)return;const n=this.isPindahanEntry(e.value),r=this.levelOfClassroom(s?s.value:"1A"),i=this.createNisAllocator(a),l=this._editingStudentId;if(l){const c=a.students.find(o=>o.studentId===l);c&&i.taken.delete(String(c.nis||"").trim())}t.value=i.peek(n?"PINDAHAN":"BARU",r).nis,t.dataset.auto="1",this.setNisBadge("auto")},setNisBadge(a){const t=document.getElementById("nis-mode-badge");if(!t)return;const e={auto:["OTOMATIS","bg-emerald-100 text-emerald-700"],manual:["MANUAL","bg-amber-100 text-amber-800"],saved:["TERSIMPAN","bg-slate-100 text-slate-500"]},s=e[a]||e.saved;t.textContent=s[0],t.className="ml-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold "+s[1]},onNisManualInput(){const a=document.getElementById("student-nis-input");a&&(a.dataset.auto="0"),this.setNisBadge("manual")},onEntryTypeChange(){if(!document.getElementById("student-entry-type"))return;const t=document.getElementById("student-nis-input");t&&t.dataset.auto==="1"&&this.fillNisInput()},regenerateNisInForm(){this.fillNisInput(),this.toast("NIS digenerate otomatis. Anda tetap dapat mengubahnya secara manual.","info")},nisSettingsCardHtml(a){const t=this.activeAcademicYearName(a),e=this.createNisAllocator(a,t),s=e.peek("BARU",1),n=e.peek("PINDAHAN",5),r=(a.students||[]).filter(i=>!String(i.nis||"").trim()||String(i.nis).trim()==="-").length;return`
          <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 space-y-4">
            <h3 class="text-sm font-extrabold text-slate-900">Penomoran Induk Siswa (NIS) Otomatis</h3>
            <p class="text-xs text-slate-500">Format <strong>{Tahun Ajaran}{Kelas}{No. Urut}</strong>. Siswa baru (masuk kelas 1): <span class="font-mono font-bold">${Security.escapeHtml(s.nis)}</span>. Siswa pindahan/mutasi masuk memakai tingkat kelas tujuannya dan <strong>melanjutkan nomor urut</strong>, mis. masuk kelas 5: <span class="font-mono font-bold">${Security.escapeHtml(n.nis)}</span>. NIS tetap dapat diubah manual pada formulir siswa.</p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div class="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70"><div class="text-[10px] font-bold text-slate-400 uppercase">Awalan TA ${Security.escapeHtml(t)}</div><div class="font-mono font-extrabold text-lg text-slate-900">${Security.escapeHtml(e.ay)}</div></div>
              <div class="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200"><div class="text-[10px] font-bold text-emerald-700 uppercase">Siswa baru (kelas 1) berikutnya</div><div class="font-mono font-extrabold text-lg text-emerald-900">${Security.escapeHtml(s.nis)}</div></div>
              <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-200"><div class="text-[10px] font-bold text-amber-700 uppercase">Pindahan ke kelas 5 berikutnya</div><div class="font-mono font-extrabold text-lg text-amber-900">${Security.escapeHtml(n.nis)}</div></div>
            </div>
            <form onsubmit="App.saveNisCounter(event)" class="flex flex-wrap items-end gap-2 text-xs">
              <div>
                <label class="block font-bold mb-1">Nomor urut terakhir terpakai</label>
                <input type="number" name="lastSeq" min="0" max="999" value="${e.getMax(1)}" class="w-40 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label class="block font-bold mb-1">Cakupan urutan</label>
                <select name="scope" class="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  <option value="TAHUN" ${e.scope==="TAHUN"?"selected":""}>Satu urutan sepanjang tahun ajaran</option>
                  <option value="KELAS" ${e.scope==="KELAS"?"selected":""}>Mulai 001 per tingkat kelas</option>
                </select>
              </div>
              <button type="submit" class="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold">Simpan</button>
              ${r>0?`<button type="button" onclick="App.assignMissingNis()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">Isi ${r} NIS kosong otomatis</button>`:""}
            </form>
            <p class="text-[10px] text-slate-400">Untuk melanjutkan penomoran buku induk lama, isi nomor terakhir (mis. 100) agar siswa berikutnya mendapat nomor 101.</p>
          </div>
        `},saveNisCounter(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=Math.max(0,Math.min(999,parseInt(e.get("lastSeq"),10)||0));t.masterData=t.masterData||{},t.masterData.nisSeqScope=e.get("scope")==="KELAS"?"KELAS":"TAHUN";const n=this.createNisAllocator(t).getMax(1),r=this.nisYearCode(this.activeAcademicYearName(t));t.masterData.nisCounters=t.masterData.nisCounters||{},t.masterData.nisCounters[r]=s;for(let l=1;l<=6;l++)t.masterData.nisCounters[r+"-k"+l]=s;const i=this.createNisAllocator(t).getMax(1);this.persistSaaSState(),this.pushActiveTenantToGAS(),s<n?this.toast(`Nomor urut minimal ${i} karena sudah dipakai siswa. Penomoran berikutnya mulai ${i+1}.`,"warning"):this.toast(`Pengaturan NIS tersimpan. NIS berikutnya memakai urutan ${i+1}.`,"success"),this.renderMasterModule(document.getElementById("main-content")),this.renderIcons()},assignMissingNis(){const a=this.getActiveTenantDB();if(!a)return;const t=this.createNisAllocator(a),e=(a.students||[]).filter(s=>!String(s.nis||"").trim()||String(s.nis).trim()==="-").sort((s,n)=>String(s.entryDate||"").localeCompare(String(n.entryDate||"")));e.forEach(s=>{s.nis=t.take(this.isPindahanEntry(s.entryType)?"PINDAHAN":"BARU",this.levelOfClassroom(s.classroom))}),t.commit(),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast(`${e.length} NIS kosong berhasil diisi otomatis.`,"success"),this.renderMasterModule(document.getElementById("main-content")),this.renderIcons()},kopLogoThumbHtml(a){const t=Security.safeImgSrc(a);return t?`<img src="${t}" alt="Logo" class="w-full h-full object-contain" />`:'<span class="text-[9px] text-slate-400 text-center leading-tight px-1">Belum ada</span>'},refreshKopLogoThumbs(){const a=this.getActiveTenantDB();if(!a)return;const t=document.getElementById("kop-logo-left-thumb"),e=document.getElementById("kop-logo-right-thumb");t&&(t.innerHTML=this.kopLogoThumbHtml(a.profile.logoLeftDataUrl)),e&&(e.innerHTML=this.kopLogoThumbHtml(a.profile.logoRightDataUrl));const s=document.getElementById("kop-live-preview-box");s&&(s.innerHTML=this.buildKopSuratHtml(a.profile))},removeKopLogo(a){const t=this.getActiveTenantDB();t&&(a==="left"?t.profile.logoLeftDataUrl="":t.profile.logoRightDataUrl="",this.persistSaaSState(),this.pushActiveTenantToGAS(),this.updateShellBranding(),this.refreshKopLogoThumbs(),this.toast(`Logo ${a==="left"?"Kiri":"Kanan"} dihapus.`,"info"))},openStudentFormModal(a=null){const t=this.getActiveTenantDB();if(!t)return;const e=a?t.students.find(o=>o.studentId===a):null;this._editingStudentId=e?e.studentId:null;const s=this.initialNisForForm(t,e),n=this.isPindahanEntry(e?e.entryType:""),r=e&&e.family?e.family:{},i=this.syncClassroomsFromStudents(t),l=`
          <form id="student-dapodik-form" onsubmit="App.saveStudentRecord(event, ${Security.jsArg(a||"")})" class="space-y-4 text-xs">
            <div class="p-3 rounded-2xl bg-sky-50 border border-blue-200 font-extrabold text-blue-900">A. Identitas Pribadi Peserta Didik (Formulir DAPODIK)</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label class="block font-bold mb-1">NIS * <span id="nis-mode-badge" class="ml-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold ${e?"bg-slate-100 text-slate-500":"bg-emerald-100 text-emerald-700"}">${e?"TERSIMPAN":"OTOMATIS"}</span></label>
                <div class="flex gap-1.5">
                  <input type="text" name="nis" id="student-nis-input" required maxlength="20" autocomplete="off" data-auto="${e?"0":"1"}" oninput="App.onNisManualInput()" value="${Security.escapeHtml(s)}" class="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-blue-800" />
                  <button type="button" onclick="App.regenerateNisInForm()" title="Generate NIS otomatis" class="px-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shrink-0"><i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i></button>
                </div>
                <p class="text-[10px] text-slate-400 mt-1">Format: TA + Kelas + Urut. Baru kelas 1: 26271100 \u2022 Pindahan ke kelas 5: 26275101 (melanjutkan urutan).</p>
              </div>
              <div><label class="block font-bold mb-1">NISN *</label><input type="text" name="nisn" required value="${Security.escapeHtml(e?.nisn||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">NIK Siswa (16 Digit)</label><input type="text" name="nik" maxlength="16" value="${Security.escapeHtml(e?.nik||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Nomor Kartu Keluarga (KK)</label><input type="text" name="noKK" maxlength="16" value="${Security.escapeHtml(e?.noKK||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">No. Registrasi Akta Lahir</label><input type="text" name="aktaRegNo" value="${Security.escapeHtml(e?.aktaRegNo||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Rombel / Kelas *</label>
                <select name="classroom" id="student-classroom-select" onchange="App.onEntryTypeChange()" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold">
                  ${i.map(o=>`<option value="${Security.escapeHtml(o.name)}" ${(e?.classroom||"1A")===o.name?"selected":""}>Kelas ${Security.escapeHtml(o.name)}</option>`).join("")}
                </select>
              </div>
              <div class="sm:col-span-2"><label class="block font-bold mb-1">Nama Lengkap (Sesuai Akta) *</label><input type="text" name="fullName" required value="${Security.escapeHtml(e?.fullName||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Nama Panggilan</label><input type="text" name="nickName" value="${Security.escapeHtml(e?.nickName||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Jenis Kelamin</label>
                <select name="gender" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  <option value="L" ${e?.gender==="L"?"selected":""}>Laki-laki (L)</option>
                  <option value="P" ${e?.gender==="P"?"selected":""}>Perempuan (P)</option>
                </select>
              </div>
              <div><label class="block font-bold mb-1">Tempat Lahir *</label><input type="text" name="birthPlace" required value="${Security.escapeHtml(e?.birthPlace||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Tanggal Lahir *</label><input type="date" name="birthDate" required value="${Security.escapeHtml(e?.birthDate||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Agama</label>
                <select name="religion" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  ${["Islam","Kristen Protestan","Katolik","Hindu","Buddha","Khonghucu"].map(o=>`<option value="${o}" ${(e?.religion||"Islam")===o?"selected":""}>${o}</option>`).join("")}
                </select>
              </div>
              <div><label class="block font-bold mb-1">Kewarganegaraan</label><input type="text" name="citizenship" value="${Security.escapeHtml(e?.citizenship||"WNI")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Berkebutuhan Khusus</label><input type="text" name="specialNeeds" value="${Security.escapeHtml(e?.specialNeeds||"Tidak Ada")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Anak Ke- / Jml Saudara</label>
                <div class="flex gap-2">
                  <input type="number" name="childOrder" value="${Security.escapeHtml(e?.childOrder||1)}" placeholder="Ke-" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                  <input type="number" name="siblingsCount" value="${Security.escapeHtml(e?.siblingsCount||1)}" placeholder="Saudara" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div class="sm:col-span-2"><label class="block font-bold mb-1">Pas Foto 3x4 (JPG/PNG)</label><input type="file" id="student-photo-input" accept="image/*" class="w-full text-[11px] bg-slate-50 p-1.5 border border-slate-200 rounded-xl" /></div>
            </div>

            <div class="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 font-extrabold text-emerald-900">B. Alamat Tempat Tinggal, Data Periodik Kesehatan &amp; Registrasi DAPODIK</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2"><label class="block font-bold mb-1">Alamat Jalan</label><input type="text" name="address" value="${Security.escapeHtml(e?.address||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div class="flex gap-2">
                <div class="w-1/2"><label class="block font-bold mb-1">RT</label><input type="text" name="rt" value="${Security.escapeHtml(e?.rt||"")}" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
                <div class="w-1/2"><label class="block font-bold mb-1">RW</label><input type="text" name="rw" value="${Security.escapeHtml(e?.rw||"")}" class="w-full px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              </div>
              <div><label class="block font-bold mb-1">Nama Dusun / Lingkungan</label><input type="text" name="dusun" value="${Security.escapeHtml(e?.dusun||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Kelurahan / Desa</label><input type="text" name="kelurahan" value="${Security.escapeHtml(e?.kelurahan||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Kecamatan</label><input type="text" name="kecamatan" value="${Security.escapeHtml(e?.kecamatan||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Kode Pos</label><input type="text" name="postalCode" value="${Security.escapeHtml(e?.postalCode||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Jenis Tinggal</label>
                <select name="livingWith" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  ${["Bersama Orang Tua","Wali","Kos","Asrama","Panti Asuhan","Lainnya"].map(o=>`<option value="${o}" ${(e?.livingWith||"Bersama Orang Tua")===o?"selected":""}>${o}</option>`).join("")}
                </select>
              </div>
              <div><label class="block font-bold mb-1">Alat Transportasi</label>
                <select name="transport" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  ${["Jalan Kaki","Antar Jemput","Sepeda","Sepeda Motor","Angkutan Umum","Lainnya"].map(o=>`<option value="${o}" ${(e?.transport||"Antar Jemput")===o?"selected":""}>${o}</option>`).join("")}
                </select>
              </div>
              <div><label class="block font-bold mb-1">Jarak ke Sekolah</label><input type="text" name="distanceToSchool" value="${Security.escapeHtml(e?.distanceToSchool||"1.0 km")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Waktu Tempuh (Menit)</label><input type="number" name="travelTimeMinutes" value="${Security.escapeHtml(e?.travelTimeMinutes||10)}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">TB (cm) / BB (kg)</label>
                <div class="flex gap-2">
                  <input type="number" name="heightCm" value="${Security.escapeHtml(e?.heightCm||"")}" placeholder="TB" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                  <input type="number" name="weightKg" value="${Security.escapeHtml(e?.weightKg||"")}" placeholder="BB" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div><label class="block font-bold mb-1">Lingkar Kepala (cm) / Gol. Darah</label>
                <div class="flex gap-2">
                  <input type="number" name="headCircumferenceCm" value="${Security.escapeHtml(e?.headCircumferenceCm||"")}" placeholder="LK" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                  <input type="text" name="bloodType" value="${Security.escapeHtml(e?.bloodType||"-")}" placeholder="Gol" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div><label class="block font-bold mb-1">Jenis Pendaftaran</label>
                <select name="entryType" id="student-entry-type" onchange="App.onEntryTypeChange()" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  ${["Siswa Baru Kelas 1","Pindahan / Mutasi Masuk","Kembali Bersekolah"].map(o=>`<option value="${o}" ${(e?.entryType||"Siswa Baru Kelas 1")===o?"selected":""}>${o}</option>`).join("")}
                </select>
              </div>
              <div><label class="block font-bold mb-1">Tanggal Masuk Sekolah</label><input type="date" name="entryDate" value="${Security.escapeHtml(e?.entryDate||new Date().toISOString().slice(0,10))}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Asal TK / PAUD / Sekolah</label><input type="text" name="previousSchool" value="${Security.escapeHtml(e?.previousSchool||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Nomor STTB / Ijazah TK</label><input type="text" name="sttbNumber" value="${Security.escapeHtml(e?.sttbNumber||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
            </div>

            <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200 font-extrabold text-amber-900">C. Data Ayah Kandung, Ibu Kandung &amp; Wali (Formulir DAPODIK)</div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div><label class="block font-bold mb-1">Nama Ayah Kandung</label><input type="text" name="fatherName" value="${Security.escapeHtml(r.fatherName||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">NIK Ayah</label><input type="text" name="fatherNik" maxlength="16" value="${Security.escapeHtml(r.fatherNik||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Tahun Lahir Ayah</label><input type="text" name="fatherBirthYear" maxlength="4" value="${Security.escapeHtml(r.fatherBirthYear||"")}" placeholder="1985" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Pendidikan Terakhir Ayah</label><input type="text" name="fatherEducation" value="${Security.escapeHtml(r.fatherEducation||"")}" placeholder="SMA / S1 / S2" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Pekerjaan Ayah</label><input type="text" name="fatherJob" value="${Security.escapeHtml(r.fatherJob||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Penghasilan &amp; No. HP Ayah</label>
                <div class="flex gap-2">
                  <input type="text" name="fatherIncome" value="${Security.escapeHtml(r.fatherIncome||"")}" placeholder="Penghasilan" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                  <input type="text" name="fatherPhone" value="${Security.escapeHtml(r.fatherPhone||"")}" placeholder="No. HP" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              </div>

              <div><label class="block font-bold mb-1">Nama Ibu Kandung *</label><input type="text" name="motherName" required value="${Security.escapeHtml(r.motherName||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">NIK Ibu</label><input type="text" name="motherNik" maxlength="16" value="${Security.escapeHtml(r.motherNik||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Tahun Lahir Ibu</label><input type="text" name="motherBirthYear" maxlength="4" value="${Security.escapeHtml(r.motherBirthYear||"")}" placeholder="1988" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Pendidikan Terakhir Ibu</label><input type="text" name="motherEducation" value="${Security.escapeHtml(r.motherEducation||"")}" placeholder="SMA / S1" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Pekerjaan Ibu</label><input type="text" name="motherJob" value="${Security.escapeHtml(r.motherJob||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Penghasilan &amp; No. HP Ibu</label>
                <div class="flex gap-2">
                  <input type="text" name="motherIncome" value="${Security.escapeHtml(r.motherIncome||"")}" placeholder="Penghasilan" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                  <input type="text" name="motherPhone" value="${Security.escapeHtml(r.motherPhone||"")}" placeholder="No. HP" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              </div>

              <div><label class="block font-bold mb-1">Nama Wali (Opsional)</label><input type="text" name="guardianName" value="${Security.escapeHtml(r.guardianName||"-")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Hubungan / Pekerjaan Wali</label>
                <div class="flex gap-2">
                  <input type="text" name="guardianRelation" value="${Security.escapeHtml(r.guardianRelation||"-")}" placeholder="Hubungan" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                  <input type="text" name="guardianJob" value="${Security.escapeHtml(r.guardianJob||"-")}" placeholder="Pekerjaan" class="w-1/2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              </div>
              <div><label class="block font-bold mb-1">No. HP Wali</label><input type="text" name="guardianPhone" value="${Security.escapeHtml(r.guardianPhone||"-")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
            </div>
          </form>
        `;this.openModal(e?`Edit Biodata DAPODIK: ${e.fullName}`:"Tambah Peserta Didik Baru (Formulir DAPODIK)",l,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="submit" form="student-dapodik-form" class="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">Simpan Data Peserta Didik</button>
        `,"max-w-4xl")},saveStudentRecord(a,t){a.preventDefault();const e=this.getActiveTenantDB();if(!e)return;const s=new FormData(a.target),n=Security.sanitizeInput(s.get("classroom")).toUpperCase(),r=parseInt(n.charAt(0),10)||1,i=document.getElementById("student-photo-input")?.files[0],l=String(s.get("nis")||"").trim();if(!l){this.toast("NIS wajib diisi. Klik tombol generate untuk membuat otomatis.","error");return}if(!/^[A-Za-z0-9.\-\/]{3,20}$/.test(l)){this.toast("NIS hanya boleh huruf/angka (3-20 karakter).","error");return}const c=e.students.find(p=>String(p.nis)===l&&p.studentId!==t);if(c){this.toast(`NIS ${l} sudah dipakai oleh ${c.fullName}. Gunakan tombol generate atau ubah manual.`,"error");return}const o=p=>{const d={nis:Security.sanitizeInput(s.get("nis")),nisn:Security.sanitizeInput(s.get("nisn")),nik:Security.sanitizeInput(s.get("nik")),noKK:Security.sanitizeInput(s.get("noKK")),aktaRegNo:Security.sanitizeInput(s.get("aktaRegNo")),fullName:Security.sanitizeInput(s.get("fullName")),nickName:Security.sanitizeInput(s.get("nickName")),gender:Security.sanitizeInput(s.get("gender")),birthPlace:Security.sanitizeInput(s.get("birthPlace")),birthDate:Security.sanitizeInput(s.get("birthDate")),religion:Security.sanitizeInput(s.get("religion"))||"Islam",citizenship:Security.sanitizeInput(s.get("citizenship"))||"WNI",specialNeeds:Security.sanitizeInput(s.get("specialNeeds"))||"Tidak Ada",childOrder:Number(s.get("childOrder"))||1,siblingsCount:Number(s.get("siblingsCount"))||1,address:Security.sanitizeInput(s.get("address")),rt:Security.sanitizeInput(s.get("rt")),rw:Security.sanitizeInput(s.get("rw")),dusun:Security.sanitizeInput(s.get("dusun")),kelurahan:Security.sanitizeInput(s.get("kelurahan")),kecamatan:Security.sanitizeInput(s.get("kecamatan")),postalCode:Security.sanitizeInput(s.get("postalCode")),livingWith:Security.sanitizeInput(s.get("livingWith"))||"Bersama Orang Tua",distanceToSchool:Security.sanitizeInput(s.get("distanceToSchool"))||"1.0 km",travelTimeMinutes:Number(s.get("travelTimeMinutes"))||10,transport:Security.sanitizeInput(s.get("transport"))||"Antar Jemput",heightCm:Security.sanitizeInput(s.get("heightCm")),weightKg:Security.sanitizeInput(s.get("weightKg")),headCircumferenceCm:Security.sanitizeInput(s.get("headCircumferenceCm")),bloodType:Security.sanitizeInput(s.get("bloodType"))||"-",previousSchool:Security.sanitizeInput(s.get("previousSchool")),sttbNumber:Security.sanitizeInput(s.get("sttbNumber")),entryType:Security.sanitizeInput(s.get("entryType"))||"Siswa Baru Kelas 1",entryDate:Security.sanitizeInput(s.get("entryDate")),currentLevel:r,classroom:n,family:{fatherName:Security.sanitizeInput(s.get("fatherName")),fatherNik:Security.sanitizeInput(s.get("fatherNik")),fatherBirthYear:Security.sanitizeInput(s.get("fatherBirthYear")),fatherEducation:Security.sanitizeInput(s.get("fatherEducation")),fatherJob:Security.sanitizeInput(s.get("fatherJob")),fatherIncome:Security.sanitizeInput(s.get("fatherIncome")),fatherPhone:Security.sanitizeInput(s.get("fatherPhone")),motherName:Security.sanitizeInput(s.get("motherName")),motherNik:Security.sanitizeInput(s.get("motherNik")),motherBirthYear:Security.sanitizeInput(s.get("motherBirthYear")),motherEducation:Security.sanitizeInput(s.get("motherEducation")),motherJob:Security.sanitizeInput(s.get("motherJob")),motherIncome:Security.sanitizeInput(s.get("motherIncome")),motherPhone:Security.sanitizeInput(s.get("motherPhone")),guardianName:Security.sanitizeInput(s.get("guardianName"))||"-",guardianRelation:Security.sanitizeInput(s.get("guardianRelation"))||"-",guardianJob:Security.sanitizeInput(s.get("guardianJob"))||"-",guardianPhone:Security.sanitizeInput(s.get("guardianPhone"))||"-"}};if(t){const m=e.students.find(u=>u.studentId===t);m&&Object.assign(m,d,{family:Object.assign({},m.family,d.family),photoDataUrl:p||m.photoDataUrl||""})}else e.students.unshift(Object.assign({},d,{studentId:"STD-"+Date.now(),photoDataUrl:p||"",status:"AKTIF",academicYear:this.state.academicYear,classHistory:[{level:r,classroom:n,year:this.state.academicYear,homeroom:`Wali Kelas ${n}`,result:"Sedang Berjalan"}],grades:[],achievements:[]}));this.createNisAllocator(e).commit(),this.syncClassroomsFromStudents(e),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.closeModal(),this.toast("Biodata peserta didik standar DAPODIK berhasil disimpan.","success"),this.navigate("students")};if(i){const p=new FileReader;p.onload=d=>o(d.target.result),p.readAsDataURL(i)}else o("")},deleteStudentRecord(a){const t=this.getActiveTenantDB();t&&(t.students=t.students.filter(e=>e.studentId!==a),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast("Data peserta didik dihapus.","info"),this.navigate("students"))},downloadStudentExcelTemplate(){if(typeof XLSX>"u"){this.ensureXlsx(()=>this.downloadStudentExcelTemplate());return}const a=this.getActiveTenantDB();if(!a||typeof XLSX>"u")return;const t=[{NIS:"262701099",NISN:"0189900112",NIK:"3603011205180001",NO_KK:"3603010908150002",NO_REG_AKTA_LAHIR:"3603-LU-12052018-0001",NAMA_LENGKAP:"Budi Pratama Putra",NAMA_PANGGILAN:"Budi",JK:"L",TEMPAT_LAHIR:"Tangerang",TANGGAL_LAHIR:"2018-05-12",AGAMA:"Islam",KEWARGANEGARAAN:"WNI",KEBUTUHAN_KHUSUS:"Tidak Ada",ANAK_KE:1,JUMLAH_SAUDARA:2,ALAMAT:"Jl. Raya Serang KM 15",RT:"001",RW:"002",DUSUN:"Cikupa",KELURAHAN:"Cikupa",KECAMATAN:"Cikupa",KODE_POS:"15710",TINGGAL_BERSAMA:"Bersama Orang Tua",JARAK_SEKOLAH:"1.5 km",WAKTU_TEMPUH_MENIT:10,TRANSPORTASI:"Antar Jemput",TINGGI_CM:125,BERAT_KG:25,LINGKAR_KEPALA_CM:50,GOLONGAN_DARAH:"O",KELAS:"1A",TANGGAL_MASUK:"2026-07-13",JENIS_PENDAFTARAN:"Siswa Baru Kelas 1",ASAL_TK_PAUD:"TK Negeri Pembina",NO_STTB_TK:"TK-2026-001",NAMA_AYAH:"Hendra Gunawan",NIK_AYAH:"3603011004850001",TAHUN_LAHIR_AYAH:"1985",PENDIDIKAN_AYAH:"S1",PEKERJAAN_AYAH:"Karyawan Swasta",PENGHASILAN_AYAH:"Rp 5.000.000 - Rp 20.000.000",HP_AYAH:"08123456789",NAMA_IBU:"Siti Nurhaliza",NIK_IBU:"3603015508880002",TAHUN_LAHIR_IBU:"1988",PENDIDIKAN_IBU:"S1",PEKERJAAN_IBU:"Ibu Rumah Tangga",PENGHASILAN_IBU:"Tidak Berpenghasilan",HP_IBU:"08129876543",NAMA_WALI:"-",HUBUNGAN_WALI:"-",PEKERJAAN_WALI:"-",HP_WALI:"-"}],e=XLSX.utils.json_to_sheet(t),s=XLSX.utils.book_new();XLSX.utils.book_append_sheet(s,e,"Template_DAPODIK_53_Kolom"),XLSX.writeFile(s,`Template_Excel_DAPODIK_${a.profile.schoolNPSN}.xlsx`),this.toast("Template Excel standar DAPODIK (53 Kolom) berhasil diunduh.","success")},handleImportStudentsExcel(a){if(typeof XLSX>"u"){this.ensureXlsx(()=>this.handleImportStudentsExcel(a));return}const t=a.target.files[0];if(!t||typeof XLSX>"u")return;if(t.size>5*1024*1024){this.toast("Ukuran file Excel maksimal 5 MB.","error"),a.target.value="";return}const e=this.getActiveTenantDB();if(!e)return;const s=new FileReader;s.onload=n=>{try{const r=XLSX.read(n.target.result,{type:"binary"}),i=r.Sheets[r.SheetNames[0]],l=XLSX.utils.sheet_to_json(i);if(l.length>3e3)throw new Error("Jumlah baris melebihi batas 3000 per impor.");let c=0,o=0;const p=this.createNisAllocator(e);l.forEach((d,m)=>{const u=Security.sanitizeInput(String(d.NAMA_LENGKAP||d.Nama||"").trim());if(!u)return;const h=Security.sanitizeInput(String(d.KELAS||d.Kelas||"1A")).toUpperCase(),g=parseInt(h.charAt(0),10)||1,v=this.isPindahanEntry(d.JENIS_PENDAFTARAN)?"PINDAHAN":"BARU";let b=Security.sanitizeInput(String(d.NIS||"")).trim();!b||b==="-"?b=p.take(v,this.levelOfClassroom(h)):p.taken.has(b)?(b=p.take(v,this.levelOfClassroom(h)),o++):p.register(b),e.students.push({studentId:`STD-${Date.now()}-${m}`,nis:b,nisn:Security.sanitizeInput(String(d.NISN||"")),nik:Security.sanitizeInput(String(d.NIK||"")),noKK:Security.sanitizeInput(String(d.NO_KK||"")),aktaRegNo:Security.sanitizeInput(String(d.NO_REG_AKTA_LAHIR||"")),fullName:u,nickName:Security.sanitizeInput(String(d.NAMA_PANGGILAN||u.split(" ")[0])),gender:Security.sanitizeInput(String(d.JK||"L")).toUpperCase().startsWith("P")?"P":"L",birthPlace:Security.sanitizeInput(String(d.TEMPAT_LAHIR||"Tangerang")),birthDate:Security.sanitizeInput(String(d.TANGGAL_LAHIR||"2018-01-01")),religion:Security.sanitizeInput(String(d.AGAMA||"Islam")),citizenship:Security.sanitizeInput(String(d.KEWARGANEGARAAN||"WNI")),specialNeeds:Security.sanitizeInput(String(d.KEBUTUHAN_KHUSUS||"Tidak Ada")),childOrder:Number(d.ANAK_KE)||1,siblingsCount:Number(d.JUMLAH_SAUDARA)||1,address:Security.sanitizeInput(String(d.ALAMAT||"")),rt:Security.sanitizeInput(String(d.RT||"")),rw:Security.sanitizeInput(String(d.RW||"")),dusun:Security.sanitizeInput(String(d.DUSUN||"")),kelurahan:Security.sanitizeInput(String(d.KELURAHAN||"")),kecamatan:Security.sanitizeInput(String(d.KECAMATAN||"")),postalCode:Security.sanitizeInput(String(d.KODE_POS||"")),livingWith:Security.sanitizeInput(String(d.TINGGAL_BERSAMA||"Bersama Orang Tua")),distanceToSchool:Security.sanitizeInput(String(d.JARAK_SEKOLAH||"1 km")),travelTimeMinutes:Number(d.WAKTU_TEMPUH_MENIT)||10,transport:Security.sanitizeInput(String(d.TRANSPORTASI||"Antar Jemput")),heightCm:d.TINGGI_CM||"",weightKg:d.BERAT_KG||"",headCircumferenceCm:d.LINGKAR_KEPALA_CM||"",bloodType:Security.sanitizeInput(String(d.GOLONGAN_DARAH||"-")),photoDataUrl:"",currentLevel:g,classroom:h,entryDate:Security.sanitizeInput(String(d.TANGGAL_MASUK||new Date().toISOString().slice(0,10))),entryType:Security.sanitizeInput(String(d.JENIS_PENDAFTARAN||"Siswa Baru")),previousSchool:Security.sanitizeInput(String(d.ASAL_TK_PAUD||"-")),sttbNumber:Security.sanitizeInput(String(d.NO_STTB_TK||"-")),status:"AKTIF",academicYear:this.state.academicYear,family:{fatherName:Security.sanitizeInput(String(d.NAMA_AYAH||"-")),fatherNik:Security.sanitizeInput(String(d.NIK_AYAH||"-")),fatherBirthYear:Security.sanitizeInput(String(d.TAHUN_LAHIR_AYAH||"-")),fatherEducation:Security.sanitizeInput(String(d.PENDIDIKAN_AYAH||"-")),fatherJob:Security.sanitizeInput(String(d.PEKERJAAN_AYAH||"-")),fatherIncome:Security.sanitizeInput(String(d.PENGHASILAN_AYAH||"-")),fatherPhone:Security.sanitizeInput(String(d.HP_AYAH||"-")),motherName:Security.sanitizeInput(String(d.NAMA_IBU||"-")),motherNik:Security.sanitizeInput(String(d.NIK_IBU||"-")),motherBirthYear:Security.sanitizeInput(String(d.TAHUN_LAHIR_IBU||"-")),motherEducation:Security.sanitizeInput(String(d.PENDIDIKAN_IBU||"-")),motherJob:Security.sanitizeInput(String(d.PEKERJAAN_IBU||"-")),motherIncome:Security.sanitizeInput(String(d.PENGHASILAN_IBU||"-")),motherPhone:Security.sanitizeInput(String(d.HP_IBU||"-")),guardianName:Security.sanitizeInput(String(d.NAMA_WALI||"-")),guardianRelation:Security.sanitizeInput(String(d.HUBUNGAN_WALI||"-")),guardianJob:Security.sanitizeInput(String(d.PEKERJAAN_WALI||"-")),guardianPhone:Security.sanitizeInput(String(d.HP_WALI||"-"))},classHistory:[{level:g,classroom:h,year:this.state.academicYear,homeroom:`Wali Kelas ${h}`,result:"Sedang Berjalan"}],grades:[],achievements:[]}),c++}),p.commit(),this.syncClassroomsFromStudents(e),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast(`Berhasil mengimpor ${c} peserta didik standar DAPODIK!`+(o?` ${o} NIS ganda diberi nomor baru otomatis.`:""),"success"),this.navigate("students")}catch(r){this.toast("Gagal membaca file Excel: "+r.message,"error")}},s.readAsBinaryString(t)},exportStudentsToExcel(){if(typeof XLSX>"u"){this.ensureXlsx(()=>this.exportStudentsToExcel());return}const a=this.getActiveTenantDB();if(!a||typeof XLSX>"u")return;const t=(a.students||[]).map((n,r)=>({NO:r+1,NIS:n.nis,NISN:n.nisn,NIK:n.nik||"-",NAMA_LENGKAP:n.fullName,JK:n.gender,TEMPAT_LAHIR:n.birthPlace,TANGGAL_LAHIR:n.birthDate,KELAS:n.classroom,NAMA_AYAH:n.family?.fatherName||"-",NAMA_IBU:n.family?.motherName||"-",ALAMAT:n.address||"-",STATUS:n.status})),e=XLSX.utils.json_to_sheet(t),s=XLSX.utils.book_new();XLSX.utils.book_append_sheet(s,e,"Buku_Induk_Siswa"),XLSX.writeFile(s,`Ekspor_Buku_Induk_${a.profile.schoolNPSN}.xlsx`),this.toast("File Excel Buku Induk berhasil diunduh.","success")},submitBatchClassGrades(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=this.state.selectedGradeClasses||[],n=t.masterData.subjects.filter(i=>i.activeForGrades!==!1);t.students.filter(i=>s.includes(i.classroom)&&i.status!=="MUTASI KELUAR"&&i.status!=="LULUS").forEach(i=>{const l={};let c=0;n.forEach(d=>{const m=Number(e.get(`score_${i.studentId}_${d.code}`))||0;l[d.code]=m,c+=m});const o=n.length>0?Number((c/n.length).toFixed(1)):0;i.grades=i.grades||[];const p=i.grades.find(d=>d.year===this.state.academicYear&&d.semester==="Ganjil");p?(p.scores=Object.assign({},p.scores,l),p.avg=o):i.grades.push({year:this.state.academicYear,semester:"Ganjil",level:i.currentLevel,scores:l,avg:o})}),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast("Semua nilai rapor berhasil disimpan.","success")},renderTransfersModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=this.state.transferReportFilter||"ALL",s=t.transfers||[],n=s.filter(r=>e==="ALL"||r.type===e);a.innerHTML=`
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Mutasi Peserta Didik &amp; Laporan Mutasi</h1>
              <p class="text-xs sm:text-sm text-slate-500">Mutasi masuk otomatis menambah siswa ke Buku Induk; mutasi keluar otomatis memperbarui status di Buku Induk.</p>
            </div>
            <div class="flex flex-wrap gap-2">
              <button onclick="App.printTransfersReportA4()" class="px-4 py-2.5 rounded-xl bg-navy-900 text-white text-xs font-bold flex items-center gap-1.5">
                <i data-lucide="printer" class="w-4 h-4 text-yellow-400"></i>
                <span>Cetak Laporan Mutasi (A4)</span>
              </button>
              <button onclick="App.openNewTransferModal('MUTASI_MASUK')" class="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">+ Ajukan Mutasi Masuk</button>
              <button onclick="App.openNewTransferModal('MUTASI_KELUAR')" class="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">+ Ajukan Mutasi Keluar</button>
            </div>
          </div>

          <div class="bg-white rounded-3xl shadow-soft border border-slate-100 overflow-hidden">
            <div class="px-6 py-4 border-b border-slate-100 flex flex-wrap gap-2">
              <button onclick="App.state.transferReportFilter='ALL'; App.navigate('transfers');" class="px-3 py-1.5 rounded-xl text-xs font-bold ${e==="ALL"?"bg-blue-600 text-white":"bg-slate-100 text-slate-600"}">Semua (${s.length})</button>
              <button onclick="App.state.transferReportFilter='MUTASI_MASUK'; App.navigate('transfers');" class="px-3 py-1.5 rounded-xl text-xs font-bold ${e==="MUTASI_MASUK"?"bg-emerald-600 text-white":"bg-slate-100 text-slate-600"}">Mutasi Masuk</button>
              <button onclick="App.state.transferReportFilter='MUTASI_KELUAR'; App.navigate('transfers');" class="px-3 py-1.5 rounded-xl text-xs font-bold ${e==="MUTASI_KELUAR"?"bg-amber-600 text-white":"bg-slate-100 text-slate-600"}">Mutasi Keluar</button>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-bold">
                  <tr>
                    <th class="px-4 py-3">Tanggal &amp; No. Surat</th>
                    <th class="px-4 py-3">Jenis</th>
                    <th class="px-4 py-3">NISN / Nama Siswa</th>
                    <th class="px-4 py-3">Nama Ibu Kandung</th>
                    <th class="px-4 py-3">Asal / Tujuan Sekolah</th>
                    <th class="px-4 py-3">Alasan &amp; Status</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${n.length===0?'<tr><td colspan="7" class="px-6 py-8 text-center text-slate-400">Belum ada catatan mutasi siswa.</td></tr>':n.map(r=>`
                    <tr>
                      <td class="px-4 py-3 font-bold">${Security.escapeHtml(r.date||"-")}<div class="text-[10px] font-mono text-slate-400">${Security.escapeHtml(r.letterNumber||"-")}</div></td>
                      <td class="px-4 py-3"><span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${r.type==="MUTASI_MASUK"?"bg-emerald-100 text-emerald-700":"bg-amber-100 text-amber-800"}">${r.type==="MUTASI_MASUK"?"MUTASI MASUK":"MUTASI KELUAR"}</span></td>
                      <td class="px-4 py-3 font-extrabold text-slate-900">${Security.escapeHtml(r.studentName)}<div class="text-[10px] font-mono text-blue-700">NISN: ${Security.escapeHtml(r.nisn||"-")} \u2022 Kelas ${Security.escapeHtml(r.targetClass||"-")}</div></td>
                      <td class="px-4 py-3">${Security.escapeHtml(r.motherName||"-")}</td>
                      <td class="px-4 py-3">${r.type==="MUTASI_MASUK"?`Dari: <strong>${Security.escapeHtml(r.originSchool)}</strong>`:`Ke: <strong>${Security.escapeHtml(r.destSchool)}</strong>`}</td>
                      <td class="px-4 py-3"><div>${Security.escapeHtml(r.reason||"-")}</div><span class="text-[10px] font-extrabold ${r.status==="APPROVED"?"text-emerald-700":"text-amber-700"}">${Security.escapeHtml(r.status)}</span></td>
                      <td class="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        ${r.status!=="APPROVED"?`<button onclick="App.approveTransfer(${Security.jsArg(r.transferId)})" class="px-2 py-1 rounded-lg bg-emerald-600 text-white font-bold">Setujui</button>`:""}
                        <button onclick="App.previewOrPrintTransferLetter(${Security.jsArg(r.transferId)}, false)" class="px-2 py-1 rounded-lg bg-sky-50 text-blue-700 font-bold">Preview</button>
                        <button onclick="App.previewOrPrintTransferLetter(${Security.jsArg(r.transferId)}, true)" class="px-2 py-1 rounded-lg bg-navy-900 text-white font-bold">Cetak</button>
                        <button onclick="App.deleteTransferRecord(${Security.jsArg(r.transferId)})" class="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 font-bold">Hapus</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `},deleteTransferRecord(a){const t=this.getActiveTenantDB();t&&(t.transfers=t.transfers.filter(e=>e.transferId!==a),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast("Catatan mutasi dihapus.","info"),this.navigate("transfers"))},previewOrPrintTransferLetter(a,t=!1){const e=this.getActiveTenantDB();if(!e)return;const s=e.transfers.find(l=>l.transferId===a);if(!s)return;const n=this.buildKopSuratHtml(e.profile),r=this.formatTempatTanggalTtd(e.profile.district,s.date),i=`
          <div class="p-3 text-xs leading-relaxed text-black">
            ${n}
            <div class="text-center font-extrabold text-sm underline uppercase my-3">SURAT KETERANGAN ${s.type==="MUTASI_MASUK"?"PENERIMAAN MUTASI MASUK":"PINDAH SEKOLAH (MUTASI KELUAR)"}</div>
            <div class="text-center mb-4">Nomor: ${Security.escapeHtml(s.letterNumber||"-")}</div>
            <p class="mb-3">Yang bertanda tangan di bawah ini Kepala <strong>${Security.escapeHtml(e.profile.schoolName)}</strong> menerangkan bahwa:</p>
            <table class="w-full mb-4 text-xs">
              <tr><td class="w-44 py-1">Nama Peserta Didik</td><td>: <strong>${Security.escapeHtml(s.studentName)}</strong></td></tr>
              <tr><td class="py-1">NISN</td><td>: ${Security.escapeHtml(s.nisn||"-")}</td></tr>
              <tr><td class="py-1">Nama Ibu Kandung</td><td>: ${Security.escapeHtml(s.motherName||"-")}</td></tr>
              <tr><td class="py-1">Kelas</td><td>: ${Security.escapeHtml(s.targetClass||"-")}</td></tr>
              <tr><td class="py-1">Tanggal Mutasi</td><td>: ${Security.escapeHtml(s.date||"-")}</td></tr>
              <tr><td class="py-1">${s.type==="MUTASI_MASUK"?"Sekolah Asal":"Sekolah Tujuan"}</td><td>: <strong>${Security.escapeHtml(s.type==="MUTASI_MASUK"?s.originSchool:s.destSchool)}</strong></td></tr>
              <tr><td class="py-1">Alasan Mutasi</td><td>: ${Security.escapeHtml(s.reason||"-")}</td></tr>
            </table>
            <div class="flex justify-end mt-8">
              <div class="text-center w-64">
                <div>${Security.escapeHtml(r)}</div>
                <div>Kepala ${Security.escapeHtml(e.profile.schoolName)},</div>
                <div class="h-16"></div>
                <div class="font-bold underline">${Security.escapeHtml(e.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(e.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `;t?this.executePrintArea(i):this.openModal("Preview Surat Keterangan Mutasi",i,'<button onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Tutup</button>',"max-w-3xl")},printTransfersReportA4(){const a=this.getActiveTenantDB();if(!a)return;const t=this.buildKopSuratHtml(a.profile),e=this.formatTempatTanggalTtd(a.profile.district),s=`
          <div class="p-2 text-xs">
            ${t}
            <div class="text-center font-extrabold text-sm underline uppercase my-3">LAPORAN REKAPITULASI MUTASI PESERTA DIDIK</div>
            <table class="w-full border-collapse border border-black text-[10px]">
              <thead>
                <tr>
                  <th class="border border-black px-2 py-1">No</th>
                  <th class="border border-black px-2 py-1">Tanggal</th>
                  <th class="border border-black px-2 py-1">Jenis Mutasi</th>
                  <th class="border border-black px-2 py-1">NISN</th>
                  <th class="border border-black px-2 py-1">Nama Siswa</th>
                  <th class="border border-black px-2 py-1">Nama Ibu</th>
                  <th class="border border-black px-2 py-1">Asal / Tujuan</th>
                  <th class="border border-black px-2 py-1">Alasan</th>
                </tr>
              </thead>
              <tbody>
                ${(a.transfers||[]).map((n,r)=>`
                  <tr>
                    <td class="border border-black px-2 py-1 text-center">${r+1}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.date||"-")}</td>
                    <td class="border border-black px-2 py-1">${n.type==="MUTASI_MASUK"?"Mutasi Masuk":"Mutasi Keluar"}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.nisn||"-")}</td>
                    <td class="border border-black px-2 py-1 font-bold">${Security.escapeHtml(n.studentName)}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.motherName||"-")}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.type==="MUTASI_MASUK"?n.originSchool:n.destSchool)}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.reason||"-")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
            <div class="flex justify-end mt-6">
              <div class="text-center w-64">
                <div>${Security.escapeHtml(e)}</div>
                <div>Kepala ${Security.escapeHtml(a.profile.schoolName)},</div>
                <div class="h-16"></div>
                <div class="font-bold underline">${Security.escapeHtml(a.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(a.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `;this.executePrintArea(s)},renderGraduationsModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.graduationCandidates||[],s=t.alumni||[];a.innerHTML=`
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Kelulusan, SKL &amp; Direktori Alumni</h1>
              <p class="text-xs sm:text-sm text-slate-500">Verifikasi kelulusan siswa kelas 6 serta sesuaikan Nomor Surat SKL dan Nomor Seri Ijazah masing-masing lulusan.</p>
            </div>
            ${e.length>0?`
              <button onclick="App.verifyBatchGraduations()" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md">
                Verifikasi &amp; Luluskan Semua Kandidat (${e.length})
              </button>
            `:""}
          </div>

          ${e.length>0?`
            <div class="bg-amber-50 border border-amber-200 p-5 rounded-3xl space-y-3">
              <h3 class="text-sm font-extrabold text-amber-900">Kandidat Kelulusan Menunggu Verifikasi (${e.length} Siswa)</h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                ${e.map(n=>`
                  <div class="p-3.5 rounded-2xl bg-white border border-amber-200 text-xs">
                    <div class="font-extrabold text-slate-900">${Security.escapeHtml(n.fullName)}</div>
                    <div class="text-slate-500 font-mono">NISN: ${Security.escapeHtml(n.nisn)} \u2022 Rata-rata: ${Security.escapeHtml(n.finalAvg)}</div>
                  </div>
                `).join("")}
              </div>
            </div>
          `:""}

          <div class="bg-white rounded-3xl shadow-soft border border-slate-100 overflow-hidden">
            <div class="px-6 py-4 border-b border-slate-100 font-extrabold text-sm text-slate-900">Direktori Alumni &amp; Lulusan Terverifikasi (${s.length})</div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-bold">
                  <tr>
                    <th class="px-4 py-3">NISN / Nama Lulusan</th>
                    <th class="px-4 py-3">Tahun Lulus</th>
                    <th class="px-4 py-3">Nomor Surat SKL</th>
                    <th class="px-4 py-3">Nomor Seri Ijazah</th>
                    <th class="px-4 py-3">Nilai Akhir</th>
                    <th class="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${s.length===0?'<tr><td colspan="6" class="px-6 py-8 text-center text-slate-400">Belum ada lulusan terverifikasi.</td></tr>':s.map(n=>`
                    <tr>
                      <td class="px-4 py-3 font-extrabold text-slate-900">${Security.escapeHtml(n.fullName)}<div class="text-[10px] font-mono text-blue-700">NISN: ${Security.escapeHtml(n.nisn)}</div></td>
                      <td class="px-4 py-3">${Security.escapeHtml(n.gradYear)}</td>
                      <td class="px-4 py-3 font-mono font-bold text-slate-700">${Security.escapeHtml(n.sklNo||"-")}</td>
                      <td class="px-4 py-3 font-mono font-bold text-emerald-700">${Security.escapeHtml(n.diplomaNo||"-")}</td>
                      <td class="px-4 py-3 font-extrabold">${Security.escapeHtml(n.finalAvg)}</td>
                      <td class="px-4 py-3 text-right space-x-1 whitespace-nowrap">
                        <button onclick="App.openEditAlumniModal(${Security.jsArg(n.alumniId)})" class="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold">Edit</button>
                        <button onclick="App.previewOrPrintSKL(${Security.jsArg(n.alumniId)}, false)" class="px-2.5 py-1 rounded-lg bg-sky-50 text-blue-700 font-bold">Preview</button>
                        <button onclick="App.previewOrPrintSKL(${Security.jsArg(n.alumniId)}, true)" class="px-2.5 py-1 rounded-lg bg-navy-900 text-white font-bold">Cetak</button>
                        <button onclick="App.deleteAlumniRecord(${Security.jsArg(n.alumniId)})" class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 font-bold">Delete</button>
                      </td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          </div>
        `},verifyBatchGraduations(){const a=this.getActiveTenantDB();if(!a||!a.graduationCandidates.length)return;const t=new Date().toISOString().slice(0,10);a.graduationCandidates.forEach((e,s)=>{const n=a.students.find(r=>r.studentId===e.studentId);n&&(n.status="LULUS"),a.alumni.unshift({alumniId:`ALM-${Date.now()}-${s}`,nis:e.nis,nisn:e.nisn,fullName:e.fullName,gender:e.gender,birthPlace:e.birthPlace,birthDate:e.birthDate,fatherName:e.fatherName||"-",gradYear:this.state.academicYear,gradDate:t,sklNo:`421.2/${100+s}/SKL/${new Date().getFullYear()}`,diplomaNo:`DN-01/D-SD/26/${String(1e3+s)}`,finalAvg:e.finalAvg||89,nextSchool:"-"})}),a.graduationCandidates=[],this.persistSaaSState(),this.pushActiveTenantToGAS(),this.renderSidebar(),this.toast("Seluruh kandidat kelulusan berhasil diverifikasi menjadi Alumni!","success"),this.navigate("graduations")},openEditAlumniModal(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.alumni.find(r=>r.alumniId===a);if(!e)return;const s=`
          <form id="edit-alumni-form" onsubmit="App.submitEditAlumni(event, ${Security.jsArg(a)})" class="space-y-3 text-xs">
            <div class="p-3 rounded-xl bg-slate-50 font-extrabold text-slate-900">${Security.escapeHtml(e.fullName)} (NISN: ${Security.escapeHtml(e.nisn)})</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label class="block font-bold mb-1">Nomor Surat SKL *</label><input type="text" name="sklNo" required value="${Security.escapeHtml(e.sklNo||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono" /></div>
              <div><label class="block font-bold mb-1">Nomor Seri Ijazah *</label><input type="text" name="diplomaNo" required value="${Security.escapeHtml(e.diplomaNo||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-mono" /></div>
              <div><label class="block font-bold mb-1">Tanggal Kelulusan</label><input type="date" name="gradDate" value="${Security.escapeHtml(e.gradDate||"")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Nilai Rata-rata Akhir</label><input type="number" step="0.1" name="finalAvg" value="${Security.escapeHtml(e.finalAvg||0)}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div class="sm:col-span-2"><label class="block font-bold mb-1">Sekolah Lanjutan (SMP/MTs)</label><input type="text" name="nextSchool" value="${Security.escapeHtml(e.nextSchool||"-")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" /></div>
            </div>
          </form>
        `;this.openModal("Sesuaikan Nomor SKL & Seri Ijazah",s,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="submit" form="edit-alumni-form" class="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">Simpan Perubahan</button>
        `,"max-w-lg")},submitEditAlumni(a,t){a.preventDefault();const e=this.getActiveTenantDB();if(!e)return;const s=e.alumni.find(r=>r.alumniId===t);if(!s)return;const n=new FormData(a.target);s.sklNo=Security.sanitizeInput(n.get("sklNo")),s.diplomaNo=Security.sanitizeInput(n.get("diplomaNo")),s.gradDate=Security.sanitizeInput(n.get("gradDate")),s.finalAvg=Number(n.get("finalAvg"))||s.finalAvg,s.nextSchool=Security.sanitizeInput(n.get("nextSchool")),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.closeModal(),this.toast("Nomor Surat SKL & Nomor Seri Ijazah berhasil disimpan.","success"),this.navigate("graduations")},deleteAlumniRecord(a){const t=this.getActiveTenantDB();t&&(t.alumni=t.alumni.filter(e=>e.alumniId!==a),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast("Data alumni dihapus.","info"),this.navigate("graduations"))},previewOrPrintSKL(a,t=!1){const e=this.getActiveTenantDB();if(!e)return;const s=e.alumni.find(d=>d.alumniId===a);if(!s)return;const n=e.students.find(d=>s.nisn&&d.nisn===s.nisn||s.nis&&d.nis===s.nis),r=e.masterData&&e.masterData.subjects?e.masterData.subjects.filter(d=>d.activeForGrades!==!1):[],i=n&&n.grades&&n.grades.length>0?n.grades[n.grades.length-1]:null,l=this.buildKopSuratHtml(e.profile),c=this.formatTempatTanggalTtd(e.profile.district,s.gradDate),o=r.length>0?r.map((d,m)=>{const u=i&&i.scores&&i.scores[d.code]!==void 0?i.scores[d.code]:s.finalAvg;return`
            <tr>
              <td style="border:1px solid #000; padding:3px 6px; text-align:center;">${m+1}</td>
              <td style="border:1px solid #000; padding:3px 6px;">${Security.escapeHtml(d.name)} (${Security.escapeHtml(d.code)})</td>
              <td style="border:1px solid #000; padding:3px 6px; text-align:center; font-weight:700;">${Security.escapeHtml(u)}</td>
            </tr>
          `}).join(""):`
          <tr>
            <td style="border:1px solid #000; padding:3px 6px; text-align:center;">1</td>
            <td style="border:1px solid #000; padding:3px 6px;">Rata-rata Nilai Seluruh Mata Pelajaran</td>
            <td style="border:1px solid #000; padding:3px 6px; text-align:center; font-weight:700;">${Security.escapeHtml(s.finalAvg)}</td>
          </tr>
        `,p=`
          <div class="p-3 text-xs leading-relaxed text-black">
            ${l}
            <div style="text-align:center; font-weight:800; font-size:14px; text-decoration:underline; text-transform:uppercase; margin-top:8px;">SURAT KETERANGAN LULUS</div>
            <div style="text-align:center; font-weight:700; margin-bottom:12px;">Nomor: ${Security.escapeHtml(s.sklNo||"-")}</div>

            <p style="margin-bottom:8px; text-align:justify;">
              Yang bertanda tangan di bawah ini, Kepala <strong>${Security.escapeHtml(e.profile.schoolName)}</strong>, NPSN: <strong>${Security.escapeHtml(e.profile.schoolNPSN||"-")}</strong>, Kabupaten/Kota <strong>${Security.escapeHtml(e.profile.district||"Tangerang")}</strong>, Provinsi <strong>${Security.escapeHtml(e.profile.province||"Banten")}</strong>, menerangkan dengan sesungguhnya bahwa:
            </p>

            <table style="width:100%; border-collapse:collapse; margin-bottom:10px; font-size:11.5px;">
              <tr><td style="width:200px; padding:2px 4px;">Nama Lengkap Peserta Didik</td><td>: <strong>${Security.escapeHtml(s.fullName)}</strong></td></tr>
              <tr><td style="padding:2px 4px;">Tempat, Tanggal Lahir</td><td>: ${Security.escapeHtml(s.birthPlace||"-")}, ${Security.escapeHtml(s.birthDate||"-")}</td></tr>
              <tr><td style="padding:2px 4px;">Nama Orang Tua / Wali</td><td>: ${Security.escapeHtml(s.fatherName||n?.family?.fatherName||"-")}</td></tr>
              <tr><td style="padding:2px 4px;">Nomor Induk Siswa (NIS)</td><td>: ${Security.escapeHtml(s.nis||"-")}</td></tr>
              <tr><td style="padding:2px 4px;">Nomor Induk Siswa Nasional (NISN)</td><td>: <strong>${Security.escapeHtml(s.nisn||"-")}</strong></td></tr>
              <tr><td style="padding:2px 4px;">Nomor Seri Ijazah</td><td>: <strong>${Security.escapeHtml(s.diplomaNo||"-")}</strong></td></tr>
              <tr><td style="padding:2px 4px;">Sekolah Asal</td><td>: ${Security.escapeHtml(e.profile.schoolName)}</td></tr>
            </table>

            <p style="margin-bottom:8px; text-align:justify;">
              Berdasarkan kriteria kelulusan peserta didik yang ditetapkan oleh satuan pendidikan serta hasil Rapat Pleno Dewan Guru pada Tahun Ajaran <strong>${Security.escapeHtml(s.gradYear)}</strong>, peserta didik tersebut di atas dinyatakan:
            </p>

            <div style="text-align:center; font-size:15px; font-weight:900; letter-spacing:2px; border:1.5px solid #000; padding:6px 12px; margin:8px auto 10px auto; width:220px;">
              L U L U S
            </div>

            <div style="font-weight:700; margin-bottom:4px;">Daftar Nilai Akhir Peserta Didik:</div>
            <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:10px;">
              <thead>
                <tr>
                  <th style="border:1px solid #000; padding:4px 6px; width:36px; text-align:center;">No</th>
                  <th style="border:1px solid #000; padding:4px 6px; text-align:left;">Mata Pelajaran</th>
                  <th style="border:1px solid #000; padding:4px 6px; width:110px; text-align:center;">Nilai Akhir</th>
                </tr>
              </thead>
              <tbody>
                ${o}
                <tr>
                  <td colspan="2" style="border:1px solid #000; padding:4px 6px; font-weight:800; text-align:right;">Rata-Rata Nilai Akhir</td>
                  <td style="border:1px solid #000; padding:4px 6px; text-align:center; font-weight:800;">${Security.escapeHtml(s.finalAvg)}</td>
                </tr>
              </tbody>
            </table>

            <p style="margin-bottom:12px; text-align:justify;">
              Surat Keterangan Lulus ini berlaku sebagai pengganti sementara ijazah sampai diterbitkannya Ijazah asli. Demikian surat keterangan ini dibuat untuk dipergunakan sebagaimana mestinya.
            </p>

            <div style="display:flex; justify-content:flex-end; margin-top:16px;">
              <div style="text-align:center; width:250px; font-size:11.5px;">
                <div>${Security.escapeHtml(c)}</div>
                <div>Kepala ${Security.escapeHtml(e.profile.schoolName)},</div>
                <div style="height:56px;"></div>
                <div style="font-weight:700; text-decoration:underline;">${Security.escapeHtml(e.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(e.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `;t?this.executePrintArea(p):this.openModal("Preview Surat Keterangan Lulus (SKL)",p,'<button onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Tutup</button>',"max-w-3xl")},renderMasterModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.profile,s=t.masterData.academicYears||[];a.innerHTML=`
          <div>
            <h1 class="text-2xl font-extrabold text-slate-900">Master Kop Surat Resmi &amp; Tahun Ajaran</h1>
            <p class="text-xs sm:text-sm text-slate-500">Atur Kop Surat dokumen cetak (Logo Kiri &amp; Kanan permanen) serta Tahun Ajaran aktif sekolah.</p>
          </div>

          <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 space-y-5">
            <h3 class="text-sm font-extrabold text-slate-900">Pratinjau &amp; Pengaturan Kop Surat Sekolah</h3>
            <div id="kop-live-preview-box" class="p-4 rounded-2xl bg-slate-50 border border-slate-200 overflow-x-auto">
              ${this.buildKopSuratHtml(e)}
            </div>

            <form onsubmit="App.saveMasterKopSettings(event)" class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div><label class="block font-bold mb-1">Baris Kop 1 (Pemerintah / Yayasan)</label><input type="text" name="kopHeader1" value="${Security.escapeHtml(e.kopHeader1||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Baris Kop 2 (Dinas Pendidikan)</label><input type="text" name="kopHeader2" value="${Security.escapeHtml(e.kopHeader2||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Nama Resmi Sekolah *</label><input type="text" name="schoolName" required value="${Security.escapeHtml(e.schoolName||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold" /></div>
              <div><label class="block font-bold mb-1">Kabupaten / Kota Penandatanganan *</label><input type="text" name="district" required value="${Security.escapeHtml(e.district||"Tangerang")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div class="sm:col-span-2"><label class="block font-bold mb-1">Alamat Lengkap / Sub-Teks Kop Surat</label><input type="text" name="kopSubText" value="${Security.escapeHtml(e.kopSubText||e.address||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">Nama Kepala Sekolah *</label><input type="text" name="headmasterName" required value="${Security.escapeHtml(e.headmasterName||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>
              <div><label class="block font-bold mb-1">NIP Kepala Sekolah</label><input type="text" name="headmasterNIP" value="${Security.escapeHtml(e.headmasterNIP||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>

              <div class="p-3.5 rounded-2xl bg-sky-50 border border-blue-200">
                <label class="block font-bold text-blue-900 mb-1">Upload Logo Kiri Kop (Pemda/Yayasan)</label>
                <input type="file" accept="image/png,image/jpeg,image/webp" onchange="App.handleKopLogoUpload(event, 'left')" class="text-xs w-full" />
                <div class="flex items-center gap-3 mt-2">
                  <div id="kop-logo-left-thumb" class="w-14 h-14 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden">${this.kopLogoThumbHtml(e.logoLeftDataUrl)}</div>
                  <div class="text-[10px] text-slate-500 flex-1">Tampil di <strong>kiri kop surat</strong> dan di <strong>sidebar aplikasi</strong> (logo sekolah).</div>
                  <button type="button" onclick="App.removeKopLogo('left')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-rose-600 text-[10px] font-bold">Hapus</button>
                </div>
              </div>

              <div class="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                <label class="block font-bold text-amber-900 mb-1">Upload Logo Kanan Kop (Tut Wuri Handayani / Lainnya)</label>
                <input type="file" accept="image/png,image/jpeg,image/webp" onchange="App.handleKopLogoUpload(event, 'right')" class="text-xs w-full" />
                <div class="flex items-center gap-3 mt-2">
                  <div id="kop-logo-right-thumb" class="w-14 h-14 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden">${this.kopLogoThumbHtml(e.logoRightDataUrl)}</div>
                  <div class="text-[10px] text-slate-500 flex-1">Tampil di <strong>kanan kop surat</strong>. Jika kosong, kop memakai logo kiri.</div>
                  <button type="button" onclick="App.removeKopLogo('right')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-rose-600 text-[10px] font-bold">Hapus</button>
                </div>
              </div>

              <div class="sm:col-span-2 flex justify-end">
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md">Simpan Kop Surat &amp; Profil Sekolah</button>
              </div>
            </form>
          </div>

          ${this.nisSettingsCardHtml(t)}

          <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 space-y-4">
            <h3 class="text-sm font-extrabold text-slate-900">Pengaturan Tahun Ajaran</h3>
            <form onsubmit="App.addAcademicYearRecord(event)" class="flex flex-wrap gap-2 text-xs">
              <input type="text" name="name" required placeholder="Contoh: 2027/2028" class="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              <select name="semester" class="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
              <button type="submit" class="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">+ Tambah Tahun Ajaran</button>
            </form>
            <div class="space-y-2 text-xs">
              ${s.map(n=>`
                <div class="p-3 rounded-2xl bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                  <div><strong>TA ${Security.escapeHtml(n.name)}</strong> \u2022 Semester ${Security.escapeHtml(n.semester)}</div>
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${n.status==="AKTIF"?"bg-emerald-100 text-emerald-700":"bg-slate-200 text-slate-600"}">${Security.escapeHtml(n.status)}</span>
                    ${n.status!=="AKTIF"?`<button onclick="App.setActiveAcademicYear(${Security.jsArg(n.id)})" class="px-3 py-1 rounded-lg bg-blue-600 text-white font-bold">Aktifkan</button>`:""}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        `},handleKopLogoUpload(a,t){const e=a.target.files[0],s=this.getActiveTenantDB();if(!e||!s)return;if(!/^image\/(png|jpeg|webp)$/.test(e.type)){this.toast("Logo harus berformat PNG, JPG, atau WebP.","error"),a.target.value="";return}if(e.size>3*1024*1024){this.toast("Ukuran logo maksimal 3 MB.","error"),a.target.value="";return}const n=new FileReader;n.onload=r=>{const i=new Image;i.onload=()=>{let l="";const c=[[220,"image/png",.92],[180,"image/png",.92],[160,"image/jpeg",.85],[120,"image/jpeg",.75]];for(const[o,p,d]of c){const m=Math.min(1,o/Math.max(i.width,i.height)),u=document.createElement("canvas");u.width=Math.max(1,Math.round(i.width*m)),u.height=Math.max(1,Math.round(i.height*m));const h=u.getContext("2d");p==="image/jpeg"&&(h.fillStyle="#ffffff",h.fillRect(0,0,u.width,u.height)),h.drawImage(i,0,0,u.width,u.height);const g=u.toDataURL(p,d);if(g.length<=15e4){l=g;break}}if(!l){this.toast("Logo terlalu kompleks. Gunakan gambar yang lebih sederhana.","error");return}t==="left"?s.profile.logoLeftDataUrl=l:s.profile.logoRightDataUrl=l,this.persistSaaSState(),this.pushActiveTenantToGAS(),this.updateShellBranding(),this.refreshKopLogoThumbs(),a.target.value="",this.toast(`Logo ${t==="left"?"Kiri":"Kanan"} Kop Surat berhasil disimpan permanen.`,"success")},i.onerror=()=>this.toast("File gambar tidak dapat dibaca.","error"),i.src=r.target.result},n.readAsDataURL(e)},saveMasterKopSettings(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target);t.profile.kopHeader1=Security.sanitizeInput(e.get("kopHeader1")),t.profile.kopHeader2=Security.sanitizeInput(e.get("kopHeader2")),t.profile.schoolName=Security.sanitizeInput(e.get("schoolName")).toUpperCase(),t.profile.district=Security.sanitizeInput(e.get("district"))||"Tangerang",t.profile.kopSubText=Security.sanitizeInput(e.get("kopSubText")),t.profile.address=t.profile.kopSubText,t.profile.headmasterName=Security.sanitizeInput(e.get("headmasterName")),t.profile.headmasterNIP=Security.sanitizeInput(e.get("headmasterNIP")),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.updateShellBranding();const s=document.getElementById("kop-live-preview-box");s&&(s.innerHTML=this.buildKopSuratHtml(t.profile)),this.toast("Pengaturan Kop Surat & Profil Sekolah berhasil disimpan.","success")},addAcademicYearRecord(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=Security.sanitizeInput(e.get("name")),n=Security.sanitizeInput(e.get("semester"));t.masterData.academicYears.push({id:"AY-"+Date.now(),name:s,semester:n,status:"ARSIP"}),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.populateAcademicYearFilter(),this.toast(`Tahun Ajaran ${s} ditambahkan.`,"success"),this.navigate("master")},setActiveAcademicYear(a){const t=this.getActiveTenantDB();t&&(t.masterData.academicYears.forEach(e=>{e.status=e.id===a?"AKTIF":"ARSIP",e.id===a&&(this.state.academicYear=e.name)}),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.populateAcademicYearFilter(),this.toast(`Tahun Ajaran ${this.state.academicYear} diaktifkan.`,"success"),this.navigate("master"))},renderSettingsModule(a){if(this.state.session.role==="SaaS Super Admin"){const n=MockStore.centralDB.ownerConfig;a.innerHTML=`
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Pengaturan Branding Platform SaaS (Owner)</h1>
              <p class="text-xs sm:text-sm text-slate-500">Logo aplikasi, nama platform, dan nomor WhatsApp Owner otomatis tampil di seluruh perangkat klien.</p>
            </div>

            <div class="card-3d-soft p-6 max-w-2xl space-y-5">
              <div class="flex items-center gap-4">
                <div id="owner-logo-preview-box" class="w-16 h-16 flex items-center justify-center overflow-hidden">
                  ${n.platformLogoDataUrl?`<img src="${Security.safeImgSrc(n.platformLogoDataUrl)}" class="w-full h-full object-contain" />`:'<div class="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center"><i data-lucide="book-open-check" class="w-7 h-7"></i></div>'}
                </div>
                <div>
                  <label class="block text-xs font-extrabold text-slate-800 uppercase mb-1">Upload Logo Aplikasi Platform</label>
                  <input type="file" accept="image/*" onchange="App.handleOwnerPlatformLogoUpload(event)" class="text-xs" />
                </div>
              </div>

              <form onsubmit="App.saveOwnerSettings(event)" class="space-y-4 text-xs">
                <div>
                  <label class="block font-bold mb-1">Nama Platform Aplikasi *</label>
                  <input type="text" name="platformName" required value="${Security.escapeHtml(n.platformName||"BUKU INDUK")}" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-bold" />
                </div>
                <div>
                  <label class="block font-bold mb-1">Nomor WhatsApp Utama Owner (Tombol KLIK WA Klien) *</label>
                  <input type="text" name="ownerWhatsapp" required value="${Security.escapeHtml(n.ownerWhatsapp||"6281234567890")}" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl font-mono font-bold" />
                </div>
                <div>
                  <label class="block font-bold mb-1">Google Cloud OAuth 2.0 Client ID (Login Google & Pendekatan A: Zero-Owner-Access)</label>
                  <p class="text-[10px] text-slate-500 mb-1">Jika diisi, layar login menampilkan tombol <strong>Masuk dengan Google</strong> untuk klien. Origin situs ini harus terdaftar di Google Cloud (lihat panduan).</p>
                  <input type="text" name="googleOauthClientId" value="${Security.escapeHtml(n.googleOauthClientId||"")}" placeholder="1234567890-xxxx.apps.googleusercontent.com" class="w-full px-3.5 py-2.5 bg-sky-50/60 border border-blue-200 rounded-xl font-mono text-[11px]" />
                  <p class="text-[11px] text-slate-500 mt-1">Jika diisi, setiap Client yang mendaftar otomatis membuat Spreadsheet &amp; Drive langsung di akun Google Client sendiri.</p>
                </div>
                <div>
                  <label class="block font-bold mb-1">Nama Tampilan Owner</label>
                  <input type="text" name="ownerName" value="${Security.escapeHtml(n.ownerName||"Owner SaaS Buku Induk")}" class="w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl" />
                </div>
                <button type="submit" class="px-6 py-3 rounded-xl bg-navy-900 hover:bg-blue-700 text-white text-xs font-extrabold shadow-md">
                  Simpan Pengaturan Owner Permanen
                </button>
              </form>
            </div>
            ${this.changePasswordCardHtml()}
          `;return}const t=this.getActiveTenantDB(),e=this.getActiveTenantMeta();if(!t)return;const s=e&&e.ownershipMode==="CLIENT_OWNED_VERIFIED";a.innerHTML=`
          <div>
            <h1 class="text-2xl font-extrabold text-slate-900">Pengaturan Identitas &amp; Kepemilikan Database Sekolah</h1>
            <p class="text-xs sm:text-sm text-slate-500">Kelola identitas sekolah, serah terima kepemilikan penuh Google Drive &amp; Sheets ke akun sekolah, serta cadangan JSON.</p>
          </div>

          <!-- PENDEKATAN B: SERAH TERIMA KEPEMILIKAN DATABASE 100% MILIK CLIENT -->
          <div class="bg-white p-6 rounded-3xl shadow-soft border ${s?"border-emerald-300":"border-blue-200"} space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${s?"bg-emerald-100 text-emerald-800":"bg-amber-100 text-amber-800"}">
                  ${s?"TERVERIFIKASI: DATABASE 100% MILIK AKUN SEKOLAH":"PENDEKATAN B: SERAH TERIMA KEPEMILIKAN KE AKUN SEKOLAH"}
                </span>
                <h3 class="text-base font-extrabold text-slate-900 mt-1">Kepemilikan Penuh Google Spreadsheet &amp; Folder Arsip Sekolah</h3>
              </div>
              <span class="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-xl">${Security.escapeHtml(e?e.dbCode:"db_client")}</span>
            </div>

            <div class="p-4 rounded-2xl bg-sky-50/70 border border-blue-100 text-xs text-slate-700 space-y-1.5 leading-relaxed">
              <div class="font-extrabold text-blue-900">Langkah 1 Kali Agar Database 100% Berada di Google Drive Milik Sekolah Anda (Bukan di Drive Owner):</div>
              <ol class="list-decimal pl-5 space-y-1">
                <li>Buat <strong>1 Folder Baru</strong> (misal: <code class="bg-white px-1.5 py-0.5 rounded font-mono">ARSIP_DIGITAL_SISWA</code>) dan <strong>1 Google Spreadsheet Baru</strong> di akun Google Drive milik sekolah Anda.</li>
                <li>Klik tombol <strong>Bagikan (Share)</strong> pada kedua file/folder tersebut, lalu tambahkan alamat email sistem/service sebagai <strong>Editor</strong> agar aplikasi dapat menulis data secara realtime.</li>
                <li>Salin <strong>URL atau ID Spreadsheet</strong> dan <strong>URL atau ID Folder Drive</strong> milik sekolah Anda ke formulir di bawah ini, lalu klik <strong>Tautkan &amp; Pindahkan 100% ke Akun Sekolah</strong>.</li>
              </ol>
              ${e&&(e.spreadsheetUrl||e.driveFolderUrl)?`
                <div class="pt-2 flex flex-wrap gap-2">
                  ${e.spreadsheetUrl?`<a href="${Security.safeExternalUrl(e.spreadsheetUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-blue-700 font-bold">Buka Spreadsheet Saat Ini \u2197</a>`:""}
                  ${e.driveFolderUrl?`<a href="${Security.safeExternalUrl(e.driveFolderUrl)}" target="_blank" rel="noopener noreferrer" class="px-3 py-1.5 rounded-xl bg-white border border-blue-200 text-blue-700 font-bold">Buka Folder Drive Saat Ini \u2197</a>`:""}
                </div>
              `:""}
            </div>

            <form onsubmit="App.submitClaimClientOwnedStorage(event)" class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <label class="block font-bold text-slate-700 mb-1">URL / ID Google Spreadsheet Milik Sekolah *</label>
                <input type="text" name="spreadsheetId" required value="${Security.escapeHtml(e?.spreadsheetId||"")}" placeholder="Tempelkan link https://docs.google.com/spreadsheets/d/... atau ID" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px]" />
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">URL / ID Folder Google Drive Arsip Milik Sekolah *</label>
                <input type="text" name="driveFolderId" required value="${Security.escapeHtml(e?.driveFolderId||"")}" placeholder="Tempelkan link https://drive.google.com/drive/folders/... atau ID" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono text-[11px]" />
              </div>
              <div class="md:col-span-2 flex justify-end">
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md flex items-center gap-2">
                  <i data-lucide="shield-check" class="w-4 h-4"></i>
                  <span>Tautkan &amp; Pindahkan 100% ke Akun Sekolah</span>
                </button>
              </div>
            </form>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100">
              <form onsubmit="App.saveClientBasicSettings(event)" class="space-y-4 text-xs">
                <div><label class="block font-bold mb-1">Nama Singkat Sidebar *</label><input type="text" name="tenantName" required value="${Security.escapeHtml(t.profile.tenantName||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl" /></div>
                <div><label class="block font-bold mb-1">Nama Resmi Sekolah *</label><input type="text" name="schoolName" required value="${Security.escapeHtml(t.profile.schoolName||"")}" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold" /></div>
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">Simpan Identitas Sekolah</button>
              </form>
            </div>

            <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 flex flex-col justify-between gap-4">
              <div class="space-y-2 text-xs">
                <h3 class="text-sm font-extrabold text-slate-900">Cadangan Database Lokal (.JSON)</h3>
                <div>Kode Database Klien: <strong class="font-mono text-blue-700">${Security.escapeHtml(e?e.dbCode:"db_client")}</strong></div>
                <p class="text-slate-500">Unduh salinan lengkap seluruh data peserta didik, nilai rapor, mutasi, alumni, dan arsip ke perangkat Anda.</p>
              </div>
              <button onclick="App.triggerBackup()" class="w-full py-2.5 px-4 rounded-xl bg-navy-900 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2">
                <i data-lucide="download" class="w-4 h-4 text-yellow-400"></i>
                <span>Unduh Cadangan Database (.JSON)</span>
              </button>
            </div>
          </div>
          ${this.changePasswordCardHtml()}
        `},async submitClaimClientOwnedStorage(a){a.preventDefault();const t=this.getActiveTenantMeta();if(!t)return;const e=new FormData(a.target),s=document.getElementById("claim-storage-feedback-box"),n=c=>{const o=String(c||"").trim(),p=o.match(/[-\w]{25,}/);return p?p[0]:o},r=n(e.get("spreadsheetId")),i=n(e.get("driveFolderId")),l=(c,o,p)=>{s&&(s.className=c?"p-3.5 rounded-2xl text-xs border bg-emerald-50 border-emerald-400 text-emerald-950 notif-soft-in":"p-3.5 rounded-2xl text-xs border bg-rose-50 border-rose-400 text-rose-950 notif-soft-in",s.innerHTML=`
            <div class="font-extrabold text-sm ${c?"text-emerald-900":"text-rose-900"}">${Security.escapeHtml(o)}</div>
            <div class="mt-0.5 font-medium ${c?"text-emerald-800":"text-rose-800"}">${Security.escapeHtml(p)}</div>
          `)};if(!r||!i){l(!1,"Proses Tautan Gagal!","URL atau ID Google Spreadsheet dan Folder Google Drive wajib diisi dengan benar."),this.toast("Proses tautan gagal: ID/URL Spreadsheet dan Folder Drive wajib diisi.","error");return}try{if(IS_PREVIEW)t.spreadsheetId=r,t.spreadsheetUrl=`https://docs.google.com/spreadsheets/d/${r}`,t.driveFolderId=i,t.driveFolderUrl=`https://drive.google.com/drive/folders/${i}`;else{const c=await this.apiCall("claimClientOwnedStorage","tenant_sync",{spreadsheetId:r,driveFolderId:i});c&&c.data&&(t.spreadsheetId=c.data.spreadsheetId,t.spreadsheetUrl=c.data.spreadsheetUrl,t.driveFolderId=c.data.driveFolderId,t.driveFolderUrl=c.data.driveFolderUrl)}t.ownershipMode="CLIENT_OWNED_VERIFIED",this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast("Proses Tautan Berhasil! Database & Folder Arsip kini 100% tertaut ke akun sekolah Anda.","success"),this.navigate("settings"),setTimeout(()=>{const c=document.getElementById("claim-storage-feedback-box");c&&(c.className="p-3.5 rounded-2xl text-xs border bg-emerald-50 border-emerald-400 text-emerald-950 notif-soft-in",c.innerHTML=`
                <div class="font-extrabold text-sm text-emerald-900">Proses Tautan Berhasil (100% Milik Sekolah)</div>
                <div class="mt-0.5 font-medium text-emerald-800">Google Spreadsheet (ID: ${Security.escapeHtml(r)}) dan Folder Drive Arsip (ID: ${Security.escapeHtml(i)}) telah terverifikasi dan aktif digunakan.</div>
              `)},20)}catch(c){const o=c&&c.message?c.message:"Gagal mengakses Spreadsheet/Folder Google Drive sekolah.";l(!1,"Proses Tautan Gagal!",o),this.toast("Proses tautan gagal: "+o,"error")}},openNewTransferModal(a="MUTASI_MASUK"){const t=this.getActiveTenantDB();if(!t)return;const e=this.syncClassroomsFromStudents(t),s=t.students.filter(i=>i.status!=="MUTASI KELUAR"&&i.status!=="LULUS"),n=`
          <form id="transfer-new-form" onsubmit="App.submitTransfer(event)" class="space-y-3 text-xs">
            <input type="hidden" name="type" value="${Security.escapeHtml(a)}" />
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold mb-1">Tanggal Mutasi *</label>
                <input type="date" name="date" required value="${new Date().toISOString().slice(0,10)}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label class="block font-bold mb-1">Nomor Surat Mutasi *</label>
                <input type="text" name="letterNumber" required placeholder="421.2/102/MUT/2026" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              </div>
            </div>

            ${a==="MUTASI_KELUAR"?`
              <div>
                <label class="block font-bold mb-1">Pilih Siswa Aktif yang Mutasi Keluar *</label>
                <select name="existingStudentId" onchange="App.prefillOutgoingTransferStudent(this.value)" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold">
                  <option value="">-- Pilih Peserta Didik --</option>
                  ${s.map(i=>`<option value="${Security.escapeHtml(i.studentId)}">${Security.escapeHtml(i.nis)} \u2014 ${Security.escapeHtml(i.fullName)} (Kelas ${Security.escapeHtml(i.classroom)})</option>`).join("")}
                </select>
              </div>
            `:""}

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-bold mb-1">NISN Siswa *</label>
                <input type="text" id="trf-nisn" name="nisn" required placeholder="015xxxxxxx" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label class="block font-bold mb-1">Nama Lengkap Siswa *</label>
                <input type="text" id="trf-student-name" name="studentName" required class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              </div>
              <div>
                <label class="block font-bold mb-1">Jenis Kelamin *</label>
                <select id="trf-gender" name="gender" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl">
                  <option value="L">Laki-laki (L)</option>
                  <option value="P">Perempuan (P)</option>
                </select>
              </div>
              <div>
                <label class="block font-bold mb-1">Kelas Tujuan / Saat Ini *</label>
                <select id="trf-target-class" name="targetClass" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold">
                  ${e.map(i=>`<option value="${Security.escapeHtml(i.name)}">Kelas ${Security.escapeHtml(i.name)}</option>`).join("")}
                </select>
              </div>
              ${a==="MUTASI_MASUK"?`
                <div>
                  <label class="block font-bold mb-1">Tempat Lahir *</label>
                  <input type="text" name="birthPlace" required value="${Security.escapeHtml(t.profile.district||"Tangerang")}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label class="block font-bold mb-1">Tanggal Lahir *</label>
                  <input type="date" name="birthDate" required value="2017-05-10" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
                <div>
                  <label class="block font-bold mb-1">Nama Ayah Kandung</label>
                  <input type="text" name="fatherName" placeholder="Nama Ayah" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              `:""}
              <div>
                <label class="block font-bold mb-1">Nama Ibu Kandung *</label>
                <input type="text" id="trf-mother-name" name="motherName" required class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
              </div>
              ${a==="MUTASI_MASUK"?`
                <div class="sm:col-span-2">
                  <label class="block font-bold mb-1">Alamat Tempat Tinggal</label>
                  <input type="text" name="address" placeholder="Alamat lengkap siswa mutasi masuk" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
                </div>
              `:""}
            </div>

            <div>
              <label class="block font-bold mb-1">${a==="MUTASI_MASUK"?"Nama Sekolah Asal *":"Nama Sekolah Tujuan Pindah *"}</label>
              <input type="text" name="schoolPartner" required placeholder="${a==="MUTASI_MASUK"?"Contoh: SDN 05 Cengkareng":"Contoh: SDN 02 Serpong"}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
            </div>

            <div>
              <label class="block font-bold mb-1">Alasan Mutasi *</label>
              <input type="text" name="reason" required placeholder="Contoh: Mengikuti kepindahan tugas orang tua" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl" />
            </div>

            <label class="flex items-center gap-2 pt-1 font-bold text-blue-700 cursor-pointer">
              <input type="checkbox" name="autoApprove" checked class="rounded" />
              <span>Langsung Setujui &amp; Sinkronkan ke Daftar Peserta Didik dan Buku Induk</span>
            </label>
          </form>
        `;this.openModal(a==="MUTASI_MASUK"?"Pengajuan Mutasi Masuk Baru":"Pengajuan Mutasi Keluar Baru",n,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="submit" form="transfer-new-form" class="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">Simpan Data Mutasi</button>
        `,"max-w-xl")},prefillOutgoingTransferStudent(a){const t=this.getActiveTenantDB();if(!t||!a)return;const e=t.students.find(c=>c.studentId===a);if(!e)return;const s=document.getElementById("trf-nisn"),n=document.getElementById("trf-student-name"),r=document.getElementById("trf-gender"),i=document.getElementById("trf-mother-name"),l=document.getElementById("trf-target-class");s&&(s.value=e.nisn||""),n&&(n.value=e.fullName||""),r&&(r.value=e.gender||"L"),i&&(i.value=e.family?.motherName||""),l&&(l.value=e.classroom||"1A")},submitTransfer(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=Security.sanitizeInput(e.get("type")),n=Security.sanitizeInput(e.get("schoolPartner")),r=e.get("autoApprove")==="on",i={transferId:"TRF-"+Date.now(),type:s,existingStudentId:Security.sanitizeInput(e.get("existingStudentId")||""),date:Security.sanitizeInput(e.get("date")),letterNumber:Security.sanitizeInput(e.get("letterNumber")),nisn:Security.sanitizeInput(e.get("nisn")),studentName:Security.sanitizeInput(e.get("studentName")),gender:Security.sanitizeInput(e.get("gender")||"L"),birthPlace:Security.sanitizeInput(e.get("birthPlace")||t.profile.district||"Tangerang"),birthDate:Security.sanitizeInput(e.get("birthDate")||"2017-01-01"),fatherName:Security.sanitizeInput(e.get("fatherName")||"-"),motherName:Security.sanitizeInput(e.get("motherName")),address:Security.sanitizeInput(e.get("address")||"-"),targetClass:Security.sanitizeInput(e.get("targetClass")).toUpperCase(),originSchool:s==="MUTASI_MASUK"?n:t.profile.schoolName,destSchool:s==="MUTASI_KELUAR"?n:t.profile.schoolName,reason:Security.sanitizeInput(e.get("reason")),status:r?"APPROVED":"PENDING_APPROVAL"};t.transfers.unshift(i),r&&this.syncTransferToStudentAndBukuInduk(i),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.renderSidebar(),this.closeModal(),r&&s==="MUTASI_MASUK"?this.toast(`Mutasi Masuk ${i.studentName} disetujui & langsung ditambahkan ke Daftar Peserta Didik!`,"success"):r&&s==="MUTASI_KELUAR"?this.toast(`Mutasi Keluar ${i.studentName} disetujui & dihapus dari Daftar Peserta Didik aktif (ditandai MUTASI KELUAR).`,"success"):this.toast("Data mutasi siswa berhasil disimpan (menunggu persetujuan).","info"),this.navigate("transfers")},approveTransfer(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.transfers.find(s=>s.transferId===a);e&&(e.status="APPROVED",this.syncTransferToStudentAndBukuInduk(e),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.renderSidebar(),this.toast(e.type==="MUTASI_MASUK"?`Mutasi Masuk ${e.studentName} disetujui & langsung masuk ke Daftar Peserta Didik!`:`Mutasi Keluar ${e.studentName} disetujui & dihapus dari Daftar Peserta Didik aktif.`,"success"),this.navigate("transfers"))},takeNisForTransfer(a,t){const e=this.createNisAllocator(a),s=e.take("PINDAHAN",this.levelOfClassroom(t.targetClass));return e.commit(),s},syncTransferToStudentAndBukuInduk(a){const t=this.getActiveTenantDB();if(!t||!a)return;const e=parseInt(String(a.targetClass||"1A").charAt(0),10)||1;if(t.transferredOutArchive=t.transferredOutArchive||[],a.type==="MUTASI_MASUK"){if(!t.students.some(n=>a.nisn&&a.nisn!=="-"&&String(n.nisn)===String(a.nisn)||String(n.fullName).trim().toLowerCase()===String(a.studentName).trim().toLowerCase())){const n={studentId:"STD-"+Date.now(),nis:this.takeNisForTransfer(t,a),nisn:a.nisn||"-",nik:"-",noKK:"-",aktaRegNo:"-",fullName:a.studentName,nickName:a.studentName.split(" ")[0],gender:a.gender||"L",birthPlace:a.birthPlace||t.profile.district||"Tangerang",birthDate:a.birthDate||"2017-01-01",religion:"Islam",citizenship:"WNI",specialNeeds:"Tidak Ada",childOrder:1,siblingsCount:1,address:a.address||"-",photoDataUrl:"",currentLevel:e,classroom:a.targetClass||"1A",entryDate:a.date||new Date().toISOString().slice(0,10),entryType:`Mutasi Masuk / Pindahan dari ${a.originSchool}`,previousSchool:a.originSchool,sttbNumber:a.letterNumber,status:"AKTIF",academicYear:this.state.academicYear,family:{fatherName:a.fatherName||"-",motherName:a.motherName||"-"},classHistory:[{level:e,classroom:a.targetClass||"1A",year:this.state.academicYear,homeroom:`Wali Kelas ${a.targetClass||"1A"}`,result:`Mutasi Masuk dari ${a.originSchool}`}],grades:[],achievements:[]};t.students.unshift(n),this.state.selectedStudentId=n.studentId,this.toast(`NIS otomatis untuk ${n.fullName}: ${n.nis}`,"success")}}else if(a.type==="MUTASI_KELUAR"){const s=t.students.findIndex(n=>a.existingStudentId&&n.studentId===a.existingStudentId||a.nisn&&a.nisn!=="-"&&String(n.nisn)===String(a.nisn)||String(n.fullName).trim().toLowerCase()===String(a.studentName).trim().toLowerCase());if(s!==-1){const n=t.students[s];n.status="MUTASI KELUAR",n.classHistory=n.classHistory||[],n.classHistory.push({level:n.currentLevel,classroom:n.classroom,year:this.state.academicYear,homeroom:"-",result:`Mutasi Keluar / Pindah ke ${a.destSchool} (${a.date})`}),t.transferredOutArchive.unshift(n),t.students.splice(s,1),this.state.selectedStudentId===n.studentId&&(this.state.selectedStudentId=t.students[0]?.studentId||null)}a.status="APPROVED",a.markedOut=!0}this.syncClassroomsFromStudents(t)},openStudentBukuInduk(a){this.state.selectedStudentId=a,this.state.selectedBukuIndukTab="identitas",this.state.bukuIndukClassFilter="ALL",this.navigate("buku-induk")},renderBukuIndukModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.students||[];if(e.length===0){a.innerHTML='<div class="bg-white p-10 rounded-3xl text-center text-slate-500 text-sm">Belum ada data siswa di Buku Induk.</div>';return}const s=this.syncClassroomsFromStudents(t),n=this.state.bukuIndukClassFilter||"ALL",r=e.filter(o=>{if(n==="ALL")return!0;if(n.startsWith("LEVEL_")){const p=Number(n.replace("LEVEL_",""));return Number(o.currentLevel)===p}return String(o.classroom).toUpperCase()===String(n).toUpperCase()}),i=r.length>0?r:e;(!this.state.selectedStudentId||!i.some(o=>o.studentId===this.state.selectedStudentId))&&(this.state.selectedStudentId=i[0].studentId);const l=i.find(o=>o.studentId===this.state.selectedStudentId),c=this.state.selectedBukuIndukTab;a.innerHTML=`
          <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div class="md:col-span-4">
                <label class="block text-[11px] font-extrabold text-slate-500 uppercase mb-1">1. Filter Tingkat / Rombel Kelas</label>
                <select onchange="App.state.bukuIndukClassFilter = this.value; App.state.selectedStudentId = null; App.navigate('buku-induk');" class="w-full px-3.5 py-2.5 bg-sky-50 border border-blue-200 rounded-xl text-xs font-extrabold text-blue-900">
                  <option value="ALL" ${n==="ALL"?"selected":""}>Pilih Semua Kelas (${e.length} Siswa)</option>
                  <optgroup label="Berdasarkan Tingkat Kelas">
                    ${[1,2,3,4,5,6].map(o=>{const p=e.filter(d=>Number(d.currentLevel)===o).length;return`<option value="LEVEL_${o}" ${n==="LEVEL_"+o?"selected":""}>Tingkat Kelas ${o} (${p} Siswa)</option>`}).join("")}
                  </optgroup>
                  <optgroup label="Berdasarkan Rombel Spesifik">
                    ${s.map(o=>{const p=e.filter(d=>String(d.classroom).toUpperCase()===String(o.name).toUpperCase()).length;return`<option value="${Security.escapeHtml(o.name)}" ${n===o.name?"selected":""}>Kelas ${Security.escapeHtml(o.name)} (${p} Siswa)</option>`}).join("")}
                  </optgroup>
                </select>
              </div>

              <div class="md:col-span-5">
                <label class="block text-[11px] font-extrabold text-slate-500 uppercase mb-1">2. Pilih Peserta Didik (${r.length} Tampil)</label>
                <select onchange="App.state.selectedStudentId = this.value; App.navigate('buku-induk');" class="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800">
                  ${r.length===0?'<option value="">-- Tidak ada siswa pada pilihan kelas ini --</option>':r.map(o=>`
                        <option value="${Security.escapeHtml(o.studentId)}" ${o.studentId===l.studentId?"selected":""}>
                          ${Security.escapeHtml(o.nis)} \u2014 ${Security.escapeHtml(o.fullName)} (Kelas ${Security.escapeHtml(o.classroom)}) [${Security.escapeHtml(o.status)}]
                        </option>
                      `).join("")}
                </select>
              </div>

              <div class="md:col-span-3 flex flex-wrap sm:flex-nowrap gap-2">
                <button onclick="App.openStudentFormModal(${Security.jsArg(l.studentId)})" class="flex-1 px-3 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center gap-1.5">
                  <i data-lucide="edit-3" class="w-4 h-4"></i>
                  <span>Edit</span>
                </button>
                <button onclick="App.printBukuIndukA4(${Security.jsArg(l.studentId)})" class="flex-1 px-3 py-2.5 rounded-xl bg-navy-900 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center justify-center gap-1.5">
                  <i data-lucide="printer" class="w-4 h-4 text-yellow-400"></i>
                  <span>Cetak A4</span>
                </button>
              </div>
            </div>

            ${r.length===0?`
              <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                Belum ada peserta didik pada filter kelas yang dipilih. Silakan pilih kelas lain atau pilih "Pilih Semua Kelas".
              </div>
            `:`
              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                <span class="text-slate-500">Menampilkan <strong>${r.length}</strong> siswa sesuai filter kelas yang dipilih.</span>
                <button onclick="App.printBatchBukuIndukA4(${Security.jsArg(n)})" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5">
                  <i data-lucide="printer" class="w-3.5 h-3.5"></i>
                  <span>Cetak Semua Buku Induk Filter Ini (${r.length} Lembar A4)</span>
                </button>
              </div>
            `}
          </div>

          <div class="bg-white rounded-3xl shadow-soft border border-slate-100 overflow-hidden">
            <div class="px-4 sm:px-6 pt-4 border-b border-slate-100 flex flex-wrap gap-2 bg-slate-50/50">
              ${[{id:"identitas",label:"A. Identitas & Kesehatan (DAPODIK)"},{id:"keluarga",label:"B. Data Orang Tua & Wali"},{id:"riwayat",label:"C. Riwayat Pendidikan, Kelas & Mutasi"},{id:"nilai",label:"D. Perkembangan Nilai & Prestasi"}].map(o=>`
                <button onclick="App.state.selectedBukuIndukTab = '${o.id}'; App.navigate('buku-induk');" class="px-3.5 py-2.5 rounded-t-xl text-xs font-extrabold border-b-2 transition ${c===o.id?"border-blue-600 text-blue-700 bg-white":"border-transparent text-slate-500 hover:text-slate-800"}">
                  ${o.label}
                </button>
              `).join("")}
            </div>

            <div class="p-4 sm:p-6">
              ${this.renderBukuIndukTabContent(l,c)}
            </div>
          </div>
        `},renderBukuIndukTabContent(a,t){if(t==="keluarga"){const e=a.family||{};return`
            <div class="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
              <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                <h4 class="font-extrabold text-slate-900 text-sm mb-2">Keterangan Ayah Kandung</h4>
                <div>Nama Ayah: <strong>${Security.escapeHtml(e.fatherName||"-")}</strong></div>
                <div>NIK Ayah: <strong>${Security.escapeHtml(e.fatherNik||"-")}</strong></div>
                <div>Tahun Lahir: <strong>${Security.escapeHtml(e.fatherBirthYear||"-")}</strong></div>
                <div>Pendidikan: <strong>${Security.escapeHtml(e.fatherEducation||"-")}</strong></div>
                <div>Pekerjaan: <strong>${Security.escapeHtml(e.fatherJob||"-")}</strong></div>
                <div>Penghasilan: <strong>${Security.escapeHtml(e.fatherIncome||"-")}</strong></div>
                <div>No. Telepon / HP: <strong>${Security.escapeHtml(e.fatherPhone||"-")}</strong></div>
              </div>
              <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                <h4 class="font-extrabold text-slate-900 text-sm mb-2">Keterangan Ibu Kandung</h4>
                <div>Nama Ibu: <strong>${Security.escapeHtml(e.motherName||"-")}</strong></div>
                <div>NIK Ibu: <strong>${Security.escapeHtml(e.motherNik||"-")}</strong></div>
                <div>Tahun Lahir: <strong>${Security.escapeHtml(e.motherBirthYear||"-")}</strong></div>
                <div>Pendidikan: <strong>${Security.escapeHtml(e.motherEducation||"-")}</strong></div>
                <div>Pekerjaan: <strong>${Security.escapeHtml(e.motherJob||"-")}</strong></div>
                <div>Penghasilan: <strong>${Security.escapeHtml(e.motherIncome||"-")}</strong></div>
                <div>No. Telepon / HP: <strong>${Security.escapeHtml(e.motherPhone||"-")}</strong></div>
              </div>
              <div class="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2">
                <h4 class="font-extrabold text-slate-900 text-sm mb-2">Keterangan Wali Siswa</h4>
                <div>Nama Wali: <strong>${Security.escapeHtml(e.guardianName||"-")}</strong></div>
                <div>Hubungan Keluarga: <strong>${Security.escapeHtml(e.guardianRelation||"-")}</strong></div>
                <div>Pekerjaan Wali: <strong>${Security.escapeHtml(e.guardianJob||"-")}</strong></div>
                <div>No. Telepon / HP: <strong>${Security.escapeHtml(e.guardianPhone||"-")}</strong></div>
              </div>
            </div>
          `}return t==="riwayat"?`
            <div class="space-y-4 text-xs">
              <div class="p-4 rounded-2xl bg-blue-50 border border-blue-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>Asal TK / PAUD / Sekolah Sebelumnya: <strong>${Security.escapeHtml(a.previousSchool||"-")}</strong></div>
                <div>Nomor STTB / Surat Pindah: <strong>${Security.escapeHtml(a.sttbNumber||"-")}</strong></div>
                <div>Jenis Pendaftaran / Keterangan Masuk: <strong>${Security.escapeHtml(a.entryType||"-")}</strong></div>
                <div>Tanggal Diterima: <strong>${Security.escapeHtml(a.entryDate||"-")}</strong> \u2022 Status: <strong class="text-blue-800">${Security.escapeHtml(a.status)}</strong></div>
              </div>
              <table class="w-full text-left border border-slate-200 rounded-xl overflow-hidden">
                <thead class="bg-slate-50 font-bold text-slate-600">
                  <tr>
                    <th class="px-4 py-2.5">Tingkat</th>
                    <th class="px-4 py-2.5">Rombel</th>
                    <th class="px-4 py-2.5">Tahun Ajaran</th>
                    <th class="px-4 py-2.5">Wali Kelas</th>
                    <th class="px-4 py-2.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-200">
                  ${(a.classHistory||[]).map(e=>`
                    <tr>
                      <td class="px-4 py-2.5 font-bold">Kelas ${Security.escapeHtml(e.level)}</td>
                      <td class="px-4 py-2.5">${Security.escapeHtml(e.classroom)}</td>
                      <td class="px-4 py-2.5">${Security.escapeHtml(e.year)}</td>
                      <td class="px-4 py-2.5">${Security.escapeHtml(e.homeroom)}</td>
                      <td class="px-4 py-2.5 font-semibold text-emerald-700">${Security.escapeHtml(e.result)}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            </div>
          `:t==="nilai"?`
            <div class="space-y-4 text-xs">
              <h4 class="font-extrabold text-slate-900 text-sm">Catatan Nilai Rapor</h4>
              ${(a.grades||[]).length===0?'<p class="text-slate-400">Belum ada catatan nilai rapor.</p>':`
                <table class="w-full text-left border border-slate-200">
                  <thead class="bg-slate-50 font-bold">
                    <tr><th class="px-4 py-2">Tahun Ajaran</th><th class="px-4 py-2">Semester</th><th class="px-4 py-2">Rincian Nilai</th><th class="px-4 py-2">Rata-rata</th></tr>
                  </thead>
                  <tbody class="divide-y divide-slate-200">
                    ${a.grades.map(e=>`
                      <tr>
                        <td class="px-4 py-2 font-bold">${Security.escapeHtml(e.year)}</td>
                        <td class="px-4 py-2">${Security.escapeHtml(e.semester)}</td>
                        <td class="px-4 py-2">${Object.entries(e.scores||{}).map(([s,n])=>`${Security.escapeHtml(s)}: <strong>${Security.escapeHtml(n)}</strong>`).join(" \u2022 ")}</td>
                        <td class="px-4 py-2 font-extrabold text-blue-700">${Security.escapeHtml(e.avg)}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              `}
              <h4 class="font-extrabold text-slate-900 text-sm pt-2">Catatan Prestasi</h4>
              ${(a.achievements||[]).length===0?'<p class="text-slate-400">Belum ada catatan prestasi.</p>':`
                <ul class="list-disc pl-5 space-y-1">
                  ${a.achievements.map(e=>`<li><strong>${Security.escapeHtml(e.title)}</strong> (${Security.escapeHtml(e.level)} \u2022 ${Security.escapeHtml(e.date)})</li>`).join("")}
                </ul>
              `}
            </div>
          `:`
          <div class="grid grid-cols-1 md:grid-cols-12 gap-6 text-xs">
            <div class="md:col-span-3 flex flex-col items-center">
              <div class="w-32 h-40 rounded-2xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                ${a.photoDataUrl?`<img src="${Security.safeImgSrc(a.photoDataUrl)}" class="w-full h-full object-cover" />`:'<span class="text-slate-400 font-bold">Pas Foto 3x4</span>'}
              </div>
              <div class="mt-2 font-mono font-bold text-blue-700">NIS: ${Security.escapeHtml(a.nis)}</div>
              <div class="font-mono text-slate-500">NISN: ${Security.escapeHtml(a.nisn)}</div>
              <div class="mt-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-extrabold">${Security.escapeHtml(a.status)}</div>
            </div>
            <div class="md:col-span-9 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div class="sm:col-span-2 p-3 rounded-xl bg-slate-50">Nama Lengkap: <strong class="block text-sm text-slate-900">${Security.escapeHtml(a.fullName)}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Nama Panggilan: <strong class="block text-slate-900">${Security.escapeHtml(a.nickName||"-")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">NIK Siswa: <strong class="block text-slate-900">${Security.escapeHtml(a.nik||"-")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Nomor Kartu Keluarga: <strong class="block text-slate-900">${Security.escapeHtml(a.noKK||"-")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">No. Reg. Akta Lahir: <strong class="block text-slate-900">${Security.escapeHtml(a.aktaRegNo||"-")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Tempat, Tanggal Lahir: <strong class="block text-slate-900">${Security.escapeHtml(a.birthPlace)}, ${Security.escapeHtml(a.birthDate)}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Jenis Kelamin / Agama: <strong class="block text-slate-900">${a.gender==="L"?"Laki-laki":"Perempuan"} \u2022 ${Security.escapeHtml(a.religion||"Islam")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Kewarganegaraan / Anak Ke: <strong class="block text-slate-900">${Security.escapeHtml(a.citizenship||"WNI")} \u2022 Anak ke-${Security.escapeHtml(a.childOrder||1)} (${Security.escapeHtml(a.siblingsCount||1)} bersaudara)</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Kebutuhan Khusus: <strong class="block text-slate-900">${Security.escapeHtml(a.specialNeeds||"Tidak Ada")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Jenis Tinggal &amp; Transportasi: <strong class="block text-slate-900">${Security.escapeHtml(a.livingWith||"-")} \u2022 ${Security.escapeHtml(a.transport||"-")}</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Jarak &amp; Waktu Tempuh: <strong class="block text-slate-900">${Security.escapeHtml(a.distanceToSchool||"-")} (${Security.escapeHtml(a.travelTimeMinutes||10)} menit)</strong></div>
              <div class="p-3 rounded-xl bg-slate-50">Data Periodik Kesehatan: <strong class="block text-slate-900">TB: ${Security.escapeHtml(a.heightCm||"-")} cm \u2022 BB: ${Security.escapeHtml(a.weightKg||"-")} kg \u2022 LK: ${Security.escapeHtml(a.headCircumferenceCm||"-")} cm \u2022 Gol. Darah: ${Security.escapeHtml(a.bloodType||"-")}</strong></div>
              <div class="sm:col-span-2 p-3 rounded-xl bg-slate-50">Alamat Lengkap: <strong class="block text-slate-900">${Security.escapeHtml(a.address||"-")} RT ${Security.escapeHtml(a.rt||"-")} / RW ${Security.escapeHtml(a.rw||"-")}, Kel. ${Security.escapeHtml(a.kelurahan||"-")}, Kec. ${Security.escapeHtml(a.kecamatan||"-")} (${Security.escapeHtml(a.postalCode||"-")})</strong></div>
            </div>
          </div>
        `},renderAcademicModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=this.syncClassroomsFromStudents(t),s=["bg-sky-50/80 border-sky-200","bg-emerald-50/80 border-emerald-200","bg-amber-50/80 border-amber-200","bg-indigo-50/80 border-indigo-200","bg-rose-50/80 border-rose-200","bg-teal-50/80 border-teal-200"];a.innerHTML=`
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Rombongan Belajar &amp; Kenaikan Kelas Massal</h1>
              <p class="text-xs sm:text-sm text-slate-500">Data rombel bersumber langsung dari Peserta Didik aktif. Proses kenaikan tingkat atau kelulusan kelas 6.</p>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            ${e.map((n,r)=>{const i=t.students.filter(c=>String(c.classroom).toUpperCase()===String(n.name).toUpperCase()&&c.status!=="MUTASI KELUAR"&&c.status!=="LULUS").length;return`
                <div class="p-5 rounded-3xl border ${s[r%s.length]} shadow-soft flex flex-col justify-between gap-4">
                  <div>
                    <div class="flex items-center justify-between">
                      <span class="px-3 py-1 rounded-full bg-white text-slate-800 text-xs font-extrabold shadow-2xs">Kelas ${Security.escapeHtml(n.name)}</span>
                      <span class="text-xs font-bold text-slate-500">Tingkat ${n.level}</span>
                    </div>
                    <div class="mt-3 text-2xl font-extrabold text-slate-900">${i} <span class="text-xs font-semibold text-slate-500">Peserta Didik</span></div>
                    <div class="text-xs text-slate-600 mt-1">Wali Kelas: <strong>${Security.escapeHtml(n.homeroom||"-")}</strong></div>
                  </div>
                  <button onclick="App.promoteClassroom(${Security.jsArg(n.name)})" ${i===0?"disabled":""} class="w-full py-2.5 px-4 rounded-xl ${n.level>=6?"bg-indigo-600 hover:bg-indigo-700":"bg-blue-600 hover:bg-blue-700"} disabled:opacity-40 text-white text-xs font-bold">
                    ${n.level>=6?"Ajukan Kelulusan Kelas 6":`Naikkan Massal ke Kelas ${n.level+1}`}
                  </button>
                </div>
              `}).join("")}
          </div>
        `},promoteClassroom(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.students.filter(i=>String(i.classroom).toUpperCase()===String(a).toUpperCase()&&i.status!=="MUTASI KELUAR"&&i.status!=="LULUS");if(e.length===0)return;const s=Number(e[0].currentLevel)||parseInt(a.charAt(0),10)||1;if(s>=6){e.forEach(i=>{t.graduationCandidates.some(l=>l.studentId===i.studentId)||t.graduationCandidates.push({studentId:i.studentId,nis:i.nis,nisn:i.nisn,fullName:i.fullName,gender:i.gender,birthPlace:i.birthPlace,birthDate:i.birthDate,fatherName:i.family?.fatherName||"-",finalAvg:i.grades&&i.grades.length>0?i.grades[i.grades.length-1].avg:88.5})}),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.renderSidebar(),this.toast(`${e.length} siswa kelas ${a} diajukan ke daftar Verifikasi Kelulusan.`,"success"),this.navigate("graduations");return}const n=s+1,r=`${n}${a.slice(1)||"A"}`;e.forEach(i=>{i.currentLevel=n,i.classroom=r,i.classHistory=i.classHistory||[],i.classHistory.push({level:n,classroom:r,year:this.state.academicYear,homeroom:`Wali Kelas ${r}`,result:"Naik Kelas"})}),this.syncClassroomsFromStudents(t),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast(`${e.length} siswa berhasil dinaikkan dari ${a} ke ${r}.`,"success"),this.navigate("academic")},renderGradesAchievementsModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=this.syncClassroomsFromStudents(t),s=t.masterData.subjects||[];this.state.selectedGradeClasses||(this.state.selectedGradeClasses=e.map(l=>l.name));const n=this.state.selectedGradeClasses,r=s.filter(l=>l.activeForGrades!==!1),i=t.students.filter(l=>n.includes(l.classroom)&&l.status!=="MUTASI KELUAR"&&l.status!=="LULUS");a.innerHTML=`
          <div>
            <h1 class="text-2xl font-extrabold text-slate-900">Penilaian Akademik &amp; Catatan Prestasi</h1>
            <p class="text-xs sm:text-sm text-slate-500">Pilih kelas dan mata pelajaran aktif untuk input nilai massal atau template Excel.</p>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <!-- Panel Pilihan Kelas + Tambah Kelas -->
            <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-extrabold text-slate-900">Pilihan Rombel / Kelas Aktif</h3>
                <span class="text-xs text-blue-600 font-bold">${n.length} Kelas Dipilih</span>
              </div>
              <div class="flex flex-wrap gap-2">
                ${e.map(l=>{const c=n.includes(l.name);return`
                    <label class="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer flex items-center gap-1.5 ${c?"bg-blue-600 text-white border-blue-600":"bg-slate-50 text-slate-700 border-slate-200"}">
                      <input type="checkbox" ${c?"checked":""} onchange="App.toggleGradeClassSelection(${Security.jsArg(l.name)})" class="hidden" />
                      <span>Kelas ${Security.escapeHtml(l.name)}</span>
                    </label>
                  `}).join("")}
              </div>
              <form onsubmit="App.addGradeClassroomQuick(event)" class="pt-2 border-t border-slate-100 flex gap-2">
                <input type="text" name="className" required placeholder="Nama Kelas (misal: 4B)" class="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
                <button type="submit" class="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold shrink-0">+ Tambah Kelas</button>
              </form>
            </div>

            <!-- Panel Pilihan Mapel + Tambah Mapel -->
            <div class="bg-white p-5 rounded-3xl shadow-soft border border-slate-100 space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-extrabold text-slate-900">Pilihan Mata Pelajaran Aktif</h3>
                <span class="text-xs text-emerald-600 font-bold">${r.length} Mapel Aktif</span>
              </div>
              <div class="flex flex-wrap gap-2">
                ${s.map(l=>{const c=l.activeForGrades!==!1;return`
                    <label class="px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer flex items-center gap-1.5 ${c?"bg-emerald-600 text-white border-emerald-600":"bg-slate-50 text-slate-700 border-slate-200"}">
                      <input type="checkbox" ${c?"checked":""} onchange="App.toggleSubjectForGrades(${Security.jsArg(l.code)})" class="hidden" />
                      <span>${Security.escapeHtml(l.code)}</span>
                    </label>
                  `}).join("")}
              </div>
              <form onsubmit="App.addSchoolSubject(event)" class="pt-2 border-t border-slate-100 flex gap-2">
                <input type="text" name="code" required maxlength="8" placeholder="Kode (BING)" class="w-24 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs uppercase" />
                <input type="text" name="name" required placeholder="Nama Mata Pelajaran" class="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
                <button type="submit" class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold shrink-0">+ Tambah Mapel</button>
              </form>
            </div>
          </div>

          <div class="bg-white rounded-3xl shadow-soft border border-slate-100 overflow-hidden">
            <div class="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold text-slate-900">Input Nilai Rapor (${Security.escapeHtml(this.state.academicYear)})</h3>
              <div class="flex flex-wrap gap-2">
                <button type="button" onclick="App.downloadGradesExcelTemplate()" class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
                  <i data-lucide="download" class="w-3.5 h-3.5"></i>
                  <span>Template Excel Nilai</span>
                </button>
                <label class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                  <i data-lucide="upload" class="w-3.5 h-3.5"></i>
                  <span>Impor Excel Nilai</span>
                  <input type="file" accept=".xlsx,.xls,.csv" onchange="App.handleImportGradesExcel(event)" class="hidden" />
                </label>
                <button type="button" onclick="App.openAchievementModal()" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold">+ Tambah Prestasi</button>
              </div>
            </div>
            <form onsubmit="App.submitBatchClassGrades(event)" class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-50 text-slate-500 uppercase text-[11px] font-bold">
                  <tr>
                    <th class="px-4 py-3">NIS / Nama Siswa</th>
                    <th class="px-4 py-3">Kelas</th>
                    ${r.map(l=>`<th class="px-3 py-3 text-center">${Security.escapeHtml(l.code)}</th>`).join("")}
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100">
                  ${i.map(l=>{const c=l.grades&&l.grades.length>0?l.grades[l.grades.length-1]:{scores:{}};return`
                      <tr>
                        <td class="px-4 py-3 font-bold text-slate-900">${Security.escapeHtml(l.fullName)}<div class="text-[10px] font-mono text-slate-400">${Security.escapeHtml(l.nis)}</div></td>
                        <td class="px-4 py-3 font-bold text-blue-700">${Security.escapeHtml(l.classroom)}</td>
                        ${r.map(o=>`
                          <td class="px-2 py-2 text-center">
                            <input type="number" min="0" max="100" name="score_${Security.escapeHtml(l.studentId)}_${Security.escapeHtml(o.code)}" value="${Security.escapeHtml(c.scores?.[o.code]??85)}" class="w-16 px-2 py-1.5 text-center bg-slate-50 border border-slate-200 rounded-lg font-bold" />
                          </td>
                        `).join("")}
                      </tr>
                    `}).join("")}
                </tbody>
              </table>
              <div class="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
                <button type="submit" class="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md">Simpan Semua Nilai Rapor</button>
              </div>
            </form>
          </div>
        `},toggleGradeClassSelection(a){const t=this.state.selectedGradeClasses||[];t.includes(a)?this.state.selectedGradeClasses=t.filter(e=>e!==a):this.state.selectedGradeClasses=[...t,a],this.navigate("grades-achievements")},addGradeClassroomQuick(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=Security.sanitizeInput(new FormData(a.target).get("className")).toUpperCase();if(e){if(!t.masterData.classrooms.some(s=>s.name.toUpperCase()===e)){const s=parseInt(e.charAt(0),10)||1;t.masterData.classrooms.push({id:"CLS-"+e,level:s,name:e,homeroom:`Wali Kelas ${e}`,capacity:30})}this.state.selectedGradeClasses=Array.from(new Set([...this.state.selectedGradeClasses||[],e])),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast(`Kelas ${e} ditambahkan dan diaktifkan.`,"success"),this.navigate("grades-achievements")}},toggleSubjectForGrades(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.masterData.subjects.find(s=>s.code===a);e&&(e.activeForGrades=e.activeForGrades===!1),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.navigate("grades-achievements")},addSchoolSubject(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=Security.sanitizeInput(e.get("code")).toUpperCase(),n=Security.sanitizeInput(e.get("name"));t.masterData.subjects.some(r=>r.code===s)||t.masterData.subjects.push({code:s,name:n,kkm:75,activeForGrades:!0}),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast(`Mata pelajaran ${n} (${s}) ditambahkan.`,"success"),this.navigate("grades-achievements")},downloadGradesExcelTemplate(){if(typeof XLSX>"u"){this.ensureXlsx(()=>this.downloadGradesExcelTemplate());return}const a=this.getActiveTenantDB();if(!a||typeof XLSX>"u")return;const t=this.state.selectedGradeClasses||[],e=a.masterData.subjects.filter(l=>l.activeForGrades!==!1),s=a.students.filter(l=>t.includes(l.classroom)&&l.status!=="MUTASI KELUAR"&&l.status!=="LULUS"),n=(s.length>0?s:a.students).map(l=>{const c=l.grades&&l.grades.length>0?l.grades[l.grades.length-1]:{scores:{}},o={NIS:l.nis,NISN:l.nisn,NAMA_SISWA:l.fullName,KELAS:l.classroom,TAHUN_AJARAN:this.state.academicYear,SEMESTER:"Ganjil"};return e.forEach(p=>{o[p.code]=c.scores?.[p.code]??85}),o}),r=XLSX.utils.json_to_sheet(n),i=XLSX.utils.book_new();XLSX.utils.book_append_sheet(i,r,"Template_Nilai_Rapor"),XLSX.writeFile(i,`Template_Nilai_Rapor_${a.profile.schoolNPSN}_${this.state.academicYear.replace("/","-")}.xlsx`),this.toast("Template Excel Nilai Rapor berhasil diunduh.","success")},handleImportGradesExcel(a){if(typeof XLSX>"u"){this.ensureXlsx(()=>this.handleImportGradesExcel(a));return}const t=a.target.files[0];if(!t||typeof XLSX>"u")return;if(t.size>5*1024*1024){this.toast("Ukuran file Excel maksimal 5 MB.","error"),a.target.value="";return}const e=this.getActiveTenantDB();if(!e)return;const s=e.masterData.subjects.filter(r=>r.activeForGrades!==!1),n=new FileReader;n.onload=r=>{try{const i=XLSX.read(r.target.result,{type:"binary"}),l=i.Sheets[i.SheetNames[0]],c=XLSX.utils.sheet_to_json(l);if(c.length>3e3)throw new Error("Jumlah baris melebihi batas 3000 per impor.");let o=0;c.forEach(p=>{const d=String(p.NIS||"").trim(),m=String(p.NISN||"").trim(),u=e.students.find(b=>d&&String(b.nis)===d||m&&String(b.nisn)===m);if(!u)return;const h={};let g=0,v=0;if(s.forEach(b=>{if(p[b.code]!==void 0&&p[b.code]!==""){const S=Number(p[b.code])||0;h[b.code]=S,g+=S,v++}}),v>0){const b=Number((g/v).toFixed(1)),S=Security.sanitizeInput(String(p.TAHUN_AJARAN||this.state.academicYear)),x=Security.sanitizeInput(String(p.SEMESTER||"Ganjil"));u.grades=u.grades||[];const A=u.grades.find(k=>k.year===S&&k.semester===x);A?(A.scores=Object.assign({},A.scores,h),A.avg=b):u.grades.push({year:S,semester:x,level:u.currentLevel,scores:h,avg:b}),o++}}),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast(`Berhasil mengimpor nilai rapor untuk ${o} peserta didik.`,"success"),this.navigate("grades-achievements")}catch(i){this.toast("Gagal membaca file Excel Nilai: "+i.message,"error")}},n.readAsBinaryString(t)},openAchievementModal(){const a=this.getActiveTenantDB();if(!a)return;const t=`
          <form id="achievement-form" onsubmit="App.submitManualAchievement(event)" class="space-y-3">
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Pilih Peserta Didik *</label>
              <select name="studentId" required class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                ${a.students.map(s=>`<option value="${Security.escapeHtml(s.studentId)}">${Security.escapeHtml(s.fullName)} (${Security.escapeHtml(s.classroom)})</option>`).join("")}
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Nama Kejuaraan / Prestasi *</label>
              <input type="text" name="title" required placeholder="Contoh: Juara 1 Lomba OSN Matematika" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tingkat</label>
                <select name="level" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <option>Kecamatan</option><option>Kabupaten / Kota</option><option>Provinsi</option><option>Nasional</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Tanggal</label>
                <input type="date" name="date" value="${new Date().toISOString().slice(0,10)}" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 uppercase mb-1">Penyelenggara</label>
              <input type="text" name="organizer" value="Dinas Pendidikan" class="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs" />
            </div>
          </form>
        `;this.openModal("Tambah Catatan Prestasi Siswa",t,`
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Batal</button>
          <button type="submit" form="achievement-form" class="px-5 py-2.5 rounded-xl bg-amber-500 text-white text-xs font-bold">Simpan Prestasi</button>
        `,"max-w-md")},submitManualAchievement(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=t.students.find(n=>n.studentId===e.get("studentId"));s&&(s.achievements=s.achievements||[],s.achievements.push({date:Security.sanitizeInput(e.get("date")),title:Security.sanitizeInput(e.get("title")),level:Security.sanitizeInput(e.get("level")),organizer:Security.sanitizeInput(e.get("organizer"))})),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.closeModal(),this.toast("Prestasi siswa berhasil dicatat ke Buku Induk.","success")},toggleArchiveStudentFolder(a){this.state.expandedArchiveFolders=this.state.expandedArchiveFolders||{},this.state.expandedArchiveFolders[a]=!this.state.expandedArchiveFolders[a],this.navigate("archives")},renderArchivesModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=["Akta Kelahiran","Kartu Keluarga (KK)","Ijazah TK / PAUD","Pas Foto Resmi","KIP / PKH / KKS","Surat Pindah / Mutasi"],s=(this.state.archiveSearch||"").toLowerCase(),n=this.state.archiveCategoryFilter||"ALL",r=this.state.expandedArchiveFolders||{},i=(t.students||[]).filter(l=>{const c=`${l.nisn||l.nis}_${l.fullName}_${l.classroom}`.toLowerCase();if(!s)return!0;const o=(t.archives||[]).some(p=>p.studentId===l.studentId&&String(p.fileName).toLowerCase().includes(s));return c.includes(s)||o});a.innerHTML=`
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h1 class="text-2xl font-extrabold text-slate-900">Arsip Digital Google Drive Sekolah</h1>
              <p class="text-xs sm:text-sm text-slate-500">Struktur Folder Utama: <code class="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-blue-700">/ARSIP_DIGITAL_SISWA/NISN_NAMA SISWA_KELAS/</code> berisi 6 Sub-Folder Dokumen.</p>
            </div>
          </div>

          <div class="bg-white p-5 sm:p-6 rounded-3xl shadow-soft border border-slate-100">
            <h3 class="text-sm font-extrabold text-slate-900 mb-3">Unggah Cepat Dokumen ke Sub-Folder Siswa (Tanpa Loading)</h3>
            <form onsubmit="App.submitArchiveUpload(event)" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              <div>
                <label class="block text-[11px] font-bold text-slate-600 uppercase mb-1">1. Folder Siswa *</label>
                <select name="studentId" required class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
                  ${t.students.map(l=>`<option value="${Security.escapeHtml(l.studentId)}">${Security.escapeHtml(l.nisn||l.nis)}_${Security.escapeHtml(l.fullName)}_${Security.escapeHtml(l.classroom)}</option>`).join("")}
                </select>
              </div>
              <div>
                <label class="block text-[11px] font-bold text-slate-600 uppercase mb-1">2. Sub-Folder Kategori *</label>
                <select name="category" required class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold">
                  ${e.map(l=>`<option value="${Security.escapeHtml(l)}">${Security.escapeHtml(l)}</option>`).join("")}
                </select>
              </div>
              <div>
                <label class="block text-[11px] font-bold text-slate-600 uppercase mb-1">3. Berkas (PDF / JPG / PNG) *</label>
                <input type="file" id="archive-file-input" accept=".pdf,image/jpeg,image/png" required class="w-full text-xs text-slate-600 bg-slate-50 p-1.5 rounded-xl border border-slate-200" />
              </div>
              <button type="submit" class="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center justify-center gap-2">
                <i data-lucide="folder-up" class="w-4 h-4"></i>
                <span>Upload ke Sub-Folder</span>
              </button>
            </form>
          </div>

          <div class="bg-white p-5 sm:p-6 rounded-3xl shadow-soft border border-slate-100 space-y-4">
            <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div class="flex flex-wrap gap-1.5">
                <button onclick="App.state.archiveCategoryFilter='ALL'; App.navigate('archives');" class="px-3 py-1.5 rounded-xl text-xs font-bold ${n==="ALL"?"bg-blue-600 text-white":"bg-slate-100 text-slate-600"}">Semua Sub-Folder</button>
                ${e.map(l=>`
                  <button onclick="App.state.archiveCategoryFilter=${Security.jsArg(l)}; App.navigate('archives');" class="px-3 py-1.5 rounded-xl text-xs font-bold ${n===l?"bg-blue-600 text-white":"bg-slate-100 text-slate-600"}">${Security.escapeHtml(l)}</button>
                `).join("")}
              </div>
              <input type="text" oninput="App.state.archiveSearch=this.value; App.navigate('archives');" value="${Security.escapeHtml(this.state.archiveSearch)}" placeholder="Cari folder NISN / Nama Siswa..." class="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs w-full md:w-64" />
            </div>

            <div class="grid grid-cols-1 gap-3">
              ${i.length===0?`
                <div class="p-8 text-center text-slate-400 text-xs">Tidak ada folder siswa yang sesuai pencarian.</div>
              `:i.map((l,c)=>{const o=`${l.nisn||l.nis}_${l.fullName}_${l.classroom}`,p=(t.archives||[]).filter(u=>u.studentId===l.studentId),d=r[l.studentId]!==void 0?r[l.studentId]:c===0||s.length>0,m=n==="ALL"?e:e.filter(u=>u===n);return`
                  <div class="rounded-2xl border ${d?"border-blue-300 bg-sky-50/30":"border-slate-200 bg-white"} overflow-hidden transition">
                    <button type="button" onclick="App.toggleArchiveStudentFolder(${Security.jsArg(l.studentId)})" class="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-sky-50/60">
                      <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl bg-amber-400/20 text-amber-600 flex items-center justify-center shrink-0">
                          <i data-lucide="${d?"folder-open":"folder"}" class="w-5 h-5"></i>
                        </div>
                        <div class="min-w-0">
                          <div class="font-mono font-extrabold text-xs sm:text-sm text-slate-900 truncate">${Security.escapeHtml(o)}</div>
                          <div class="text-[11px] text-slate-500">6 Sub-Folder Kategori \u2022 <strong class="text-blue-700">${p.length} Dokumen Tersimpan</strong></div>
                        </div>
                      </div>
                      <span class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 shrink-0">
                        ${d?"Tutup Folder":"Buka Sub-Folder"}
                      </span>
                    </button>

                    ${d?`
                      <div class="p-4 pt-1 border-t border-slate-200/70 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        ${m.map(u=>{const h=p.filter(g=>g.category===u);return`
                            <div class="p-3.5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs flex flex-col justify-between gap-2.5">
                              <div>
                                <div class="flex items-center justify-between gap-2 mb-2">
                                  <div class="flex items-center gap-2 min-w-0">
                                    <i data-lucide="folder-closed" class="w-4 h-4 text-blue-600 shrink-0"></i>
                                    <span class="text-xs font-extrabold text-slate-800 truncate">${Security.escapeHtml(u)}</span>
                                  </div>
                                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${h.length>0?"bg-emerald-100 text-emerald-700":"bg-slate-100 text-slate-500"}">${h.length} File</span>
                                </div>

                                ${h.length===0?`
                                  <div class="text-[11px] text-slate-400 italic py-2">Sub-folder kosong</div>
                                `:`
                                  <div class="space-y-1.5">
                                    ${h.map(g=>`
                                      <div class="p-2 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2 text-[11px]">
                                        <div class="min-w-0 flex-1">
                                          <div class="font-bold text-slate-800 truncate" title="${Security.escapeHtml(g.fileName)}">${Security.escapeHtml(g.fileName)}</div>
                                          <div class="text-[10px] text-slate-400">${Security.escapeHtml(g.size||"-")}</div>
                                        </div>
                                        <div class="flex items-center gap-1 shrink-0">
                                          <button type="button" onclick="App.previewArchiveDocument(${Security.jsArg(g.docId)})" class="px-2 py-1 rounded-lg bg-blue-600 text-white font-bold text-[10px]">Preview</button>
                                          <button type="button" onclick="App.deleteArchiveDocument(${Security.jsArg(g.docId)})" class="px-1.5 py-1 rounded-lg bg-rose-50 text-rose-600 font-bold text-[10px]">Hapus</button>
                                        </div>
                                      </div>
                                    `).join("")}
                                  </div>
                                `}
                              </div>
                            </div>
                          `}).join("")}
                      </div>
                    `:""}
                  </div>
                `}).join("")}
            </div>
          </div>
        `},submitArchiveUpload(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target),s=document.getElementById("archive-file-input")?.files[0];if(!s)return;if(!["application/pdf","image/jpeg","image/png"].includes(s.type)){this.toast("Tipe berkas tidak diizinkan. Hanya PDF, JPG, atau PNG.","error");return}if(s.size>5*1024*1024){this.toast("Ukuran berkas maksimal 5 MB.","error");return}const n=Security.sanitizeInput(e.get("studentId")),r=Security.sanitizeInput(e.get("category")),i=t.students.find(c=>c.studentId===n);if(!i)return;const l=new FileReader;l.onload=c=>{const o=c.target.result,p=String(o).split(",")[1]||"",m=`/ARSIP_DIGITAL_SISWA/${`${i.nisn||i.nis}_${i.fullName}_${i.classroom}`}/${r}/`,h={docId:"DOC-"+Date.now(),studentId:i.studentId,studentName:i.fullName,category:r,fileName:s.name,mimeType:s.type,dataUrl:o,driveFileUrl:"",size:Math.max(1,Math.round(s.size/1024))+" KB",uploadedAt:new Date().toLocaleString("id-ID"),drivePath:m,version:1,status:"TERVERIFIKASI"};t.archives.unshift(h),this.state.expandedArchiveFolders=this.state.expandedArchiveFolders||{},this.state.expandedArchiveFolders[i.studentId]=!0,this.persistSaaSState(),this.toast(`Berkas langsung tersimpan di ${m}`,"success"),this.navigate("archives"),IS_PREVIEW||(ClientGoogleOAuth.hasValidToken()?ClientGoogleOAuth.uploadFileToClientDrive(i,r,s).then(g=>{g&&g.fileUrl&&(h.driveFileUrl=g.fileUrl,this.persistSaaSState()),this.pushActiveTenantToGAS()}).catch(g=>this.toast("Berkas belum terunggah ke Google Drive sekolah: "+g.message,"error")):this.apiCall("uploadDocument","student_documents",{studentId:i.studentId,nis:i.nis,nisn:i.nisn,studentName:i.fullName,classroom:i.classroom,category:r,fileName:s.name,mimeType:s.type,base64Data:p}).then(g=>{g&&g.data&&g.data.fileUrl&&(h.driveFileUrl=g.data.fileUrl,this.persistSaaSState()),this.pushActiveTenantToGAS()}).catch(g=>this.toast("Berkas belum terunggah ke Google Drive sekolah: "+g.message,"error")))},l.readAsDataURL(s)},previewArchiveDocument(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.archives.find(r=>r.docId===a);if(!e)return;let s="";e.dataUrl&&String(e.mimeType).includes("pdf")?s=`<iframe sandbox src="${Security.safeDocSrc(e.dataUrl)}" class="w-full h-[65vh] rounded-xl border border-slate-200"></iframe>`:e.dataUrl&&String(e.mimeType).startsWith("image/")?s=`<div class="flex justify-center bg-slate-100 p-4 rounded-xl"><img src="${Security.safeDocSrc(e.dataUrl)}" alt="${Security.escapeHtml(e.fileName)}" class="max-h-[65vh] object-contain rounded-lg" /></div>`:e.driveFileUrl?s=`<div class="p-6 text-center space-y-3"><p class="text-xs text-slate-600">Berkas tersimpan di Google Drive sekolah.</p><a href="${Security.safeExternalUrl(e.driveFileUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold">Buka File di Google Drive</a></div>`:s=`
            <div class="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
              <div class="font-extrabold text-slate-900">${Security.escapeHtml(e.fileName)}</div>
              <div class="text-xs text-slate-500">Lokasi Folder Drive: <code class="font-mono text-blue-700">${Security.escapeHtml(e.drivePath)}</code></div>
              <p class="text-xs text-slate-400">Data contoh bawaan tidak memuat konten file biner. Unggah file PDF/JPG/PNG untuk melihat pratinjau langsung di sini.</p>
            </div>
          `;const n=`
          ${Security.safeDocSrc(e.dataUrl)?`<a href="${Security.safeDocSrc(e.dataUrl)}" download="${Security.escapeHtml(e.fileName)}" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">Unduh Berkas</a>`:""}
          <button type="button" onclick="App.closeModal()" class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">Tutup</button>
        `;this.openModal(`Preview Arsip: ${e.fileName}`,s,n,"max-w-4xl")},deleteArchiveDocument(a){const t=this.getActiveTenantDB();t&&(t.archives=t.archives.filter(e=>e.docId!==a),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.toast("Dokumen arsip dihapus.","info"),this.navigate("archives"))},renderReportsModule(a){const t=this.getActiveTenantDB();if(!t)return;const e=this.syncClassroomsFromStudents(t),s=(t.students||[]).length;a.innerHTML=`
          <div>
            <h1 class="text-2xl font-extrabold text-slate-900">Laporan Resmi &amp; Ekspor Data</h1>
            <p class="text-xs sm:text-sm text-slate-500">Cetak Lembar Buku Induk Siswa per Tingkat Kelas, Register Induk (A4), atau ekspor ke Microsoft Excel.</p>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <!-- Kartu 0: Daftar Peserta Didik (NIS, NISN, Nama, Kelas) per tingkat -->
            <div class="md:col-span-3 bg-white p-6 rounded-3xl shadow-soft border border-slate-100 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div class="space-y-3 flex-1">
                <div class="flex items-center gap-3">
                  <div class="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0"><i data-lucide="list-ordered" class="w-6 h-6"></i></div>
                  <div>
                    <h3 class="text-base font-extrabold text-slate-900">Cetak Daftar Peserta Didik (NIS, NISN, Nama, Kelas)</h3>
                    <p class="text-xs text-slate-500">Diurutkan menurut angkatan NIS (4 digit awal, tahun terbaru \u2192 lama) lalu nama peserta didik A\u2013Z. Hanya siswa berstatus aktif.</p>
                  </div>
                </div>
                <div class="max-w-xl">
                  <label class="block text-[11px] font-bold text-slate-600 uppercase mb-1">Pilih Tingkat Kelas:</label>
                  <select id="report-student-list-level" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800">
                    <option value="ALL">Semua Tingkat Kelas (${(t.students||[]).filter(n=>n.status==="AKTIF").length} Siswa)</option>
                    ${[1,2,3,4,5,6].map(n=>{const r=(t.students||[]).filter(l=>l.status==="AKTIF"&&this.studentLevel(l)===n),i=Array.from(new Set(r.map(l=>this.nisCohortKey(l.nis)))).filter(l=>l!=="0000").sort().reverse();return`<option value="${n}">Kelas ${n} (${r.length} Siswa)${i.length?" \u2014 angkatan NIS "+i.join(", "):""}</option>`}).join("")}
                  </select>
                </div>
              </div>
              <button onclick="App.printStudentListReport(document.getElementById('report-student-list-level').value)" class="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-md">
                <i data-lucide="printer" class="w-4 h-4"></i>
                <span>Cetak Daftar Peserta Didik</span>
              </button>
            </div>

            <!-- Kartu 1: Cetak Buku Induk Siswa per Tingkat Kelas -->
            <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 flex flex-col justify-between gap-4">
              <div class="space-y-3">
                <div class="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center">
                  <i data-lucide="book-open" class="w-6 h-6"></i>
                </div>
                <h3 class="text-base font-extrabold text-slate-900">Cetak Buku Induk Siswa (A4)</h3>
                <p class="text-xs text-slate-500">Pilih tingkat kelas atau rombel untuk mencetak lembar Buku Induk lengkap per siswa.</p>
                <div>
                  <label class="block text-[11px] font-bold text-slate-600 uppercase mb-1">Pilih Tingkat / Rombel Kelas:</label>
                  <select id="report-buku-induk-class-select" class="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800">
                    <option value="ALL">Semua Tingkat Kelas (${s} Siswa)</option>
                    <optgroup label="Berdasarkan Tingkat Kelas">
                      ${[1,2,3,4,5,6].map(n=>{const r=t.students.filter(i=>Number(i.currentLevel)===n).length;return`<option value="LEVEL_${n}">Tingkat Kelas ${n} (${r} Siswa)</option>`}).join("")}
                    </optgroup>
                    <optgroup label="Berdasarkan Rombel">
                      ${e.map(n=>{const r=t.students.filter(i=>String(i.classroom).toUpperCase()===String(n.name).toUpperCase()).length;return`<option value="${Security.escapeHtml(n.name)}">Kelas ${Security.escapeHtml(n.name)} (${r} Siswa)</option>`}).join("")}
                    </optgroup>
                  </select>
                </div>
              </div>
              <button onclick="App.printBatchBukuIndukA4(document.getElementById('report-buku-induk-class-select').value)" class="w-full px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md flex items-center justify-center gap-2">
                <i data-lucide="printer" class="w-4 h-4"></i>
                <span>Cetak Buku Induk Pilihan (A4)</span>
              </button>
            </div>

            <!-- Kartu 2: Cetak Register Induk Peserta Didik -->
            <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 flex flex-col justify-between gap-4">
              <div class="space-y-3">
                <div class="w-12 h-12 rounded-2xl bg-navy-900 text-yellow-400 flex items-center justify-center">
                  <i data-lucide="printer" class="w-6 h-6"></i>
                </div>
                <h3 class="text-base font-extrabold text-slate-900">Cetak Register Buku Induk (A4)</h3>
                <p class="text-xs text-slate-500">Mencetak tabel rekap daftar seluruh peserta didik lengkap dengan kop surat resmi dan tanda tangan Kepala Sekolah.</p>
              </div>
              <button onclick="App.printRegisterIndukA4()" class="w-full px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2">
                <i data-lucide="printer" class="w-4 h-4 text-yellow-400"></i>
                <span>Cetak Register Induk (A4)</span>
              </button>
            </div>

            <!-- Kartu 3: Ekspor Excel -->
            <div class="bg-white p-6 rounded-3xl shadow-soft border border-slate-100 flex flex-col justify-between gap-4">
              <div class="space-y-3">
                <div class="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
                  <i data-lucide="file-spreadsheet" class="w-6 h-6"></i>
                </div>
                <h3 class="text-base font-extrabold text-slate-900">Ekspor Database ke Excel (.XLSX)</h3>
                <p class="text-xs text-slate-500">Mengunduh seluruh data biodata peserta didik, orang tua, kelas, dan status ke dalam file Excel.</p>
              </div>
              <button onclick="App.exportStudentsToExcel()" class="w-full px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2">
                <i data-lucide="download" class="w-4 h-4"></i>
                <span>Unduh File Excel (.XLSX)</span>
              </button>
            </div>
          </div>
        `},buildSingleStudentBukuIndukSheetHtml(a,t,e=!0){const s=t.family||{},n=this.buildKopSuratHtml(a.profile),r=this.formatTempatTanggalTtd(a.profile.district),i=t.classHistory||[],l=t.grades||[],c=t.achievements||[],o=`
          <div class="p-1 text-[11px] leading-snug text-black print-page-break">
            ${n}
            <div style="text-align:center; font-weight:800; font-size:13px; text-decoration:underline; text-transform:uppercase; margin:6px 0 8px 0;">
              LEMBAR BUKU INDUK PESERTA DIDIK \u2014 HALAMAN 1: BIODATA DAPODIK
            </div>

            <table style="width:100%; border-collapse:collapse; margin-bottom:8px;">
              <tr>
                <td style="vertical-align:top;">
                  <table style="width:100%; border-collapse:collapse; font-size:10.5px;">
                    <tr><td style="width:190px; padding:2px 4px; font-weight:700;">Nomor Induk Siswa (NIS)</td><td>: <strong>${Security.escapeHtml(t.nis)}</strong></td></tr>
                    <tr><td style="padding:2px 4px; font-weight:700;">NISN</td><td>: <strong>${Security.escapeHtml(t.nisn)}</strong></td></tr>
                    <tr><td style="padding:2px 4px; font-weight:700;">NIK / No. Kartu Keluarga</td><td>: ${Security.escapeHtml(t.nik||"-")} / ${Security.escapeHtml(t.noKK||"-")}</td></tr>
                    <tr><td style="padding:2px 4px; font-weight:700;">No. Registrasi Akta Lahir</td><td>: ${Security.escapeHtml(t.aktaRegNo||"-")}</td></tr>
                    <tr><td style="padding:2px 4px; font-weight:700;">Rombel / Kelas Saat Ini</td><td>: Kelas ${Security.escapeHtml(t.classroom)} (Status: ${Security.escapeHtml(t.status)})</td></tr>
                  </table>
                </td>
                <td style="width:92px; text-align:right; vertical-align:top;">
                  <div style="width:82px; height:104px; border:1px solid #000; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; text-align:center; font-size:9px;">
                    ${t.photoDataUrl?`<img src="${Security.safeImgSrc(t.photoDataUrl)}" style="width:100%; height:100%; object-fit:cover;" />`:"PAS FOTO<br/>3 x 4"}
                  </div>
                </td>
              </tr>
            </table>

            <table style="width:100%; border-collapse:collapse; font-size:10.5px; margin-bottom:10px;">
              <tr><td colspan="3" style="border:1px solid #000; padding:3px 6px; font-weight:800;">A. KETERANGAN PRIBADI PESERTA DIDIK (DAPODIK)</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; width:24px; text-align:center;">1</td><td style="border:1px solid #000; padding:2.5px 6px; width:220px;">Nama Lengkap (Sesuai Akta)</td><td style="border:1px solid #000; padding:2.5px 6px; font-weight:700;">${Security.escapeHtml(t.fullName)}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">2</td><td style="border:1px solid #000; padding:2.5px 6px;">Nama Panggilan</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.nickName||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">3</td><td style="border:1px solid #000; padding:2.5px 6px;">Jenis Kelamin</td><td style="border:1px solid #000; padding:2.5px 6px;">${t.gender==="L"?"Laki-laki":"Perempuan"}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">4</td><td style="border:1px solid #000; padding:2.5px 6px;">Tempat, Tanggal Lahir</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.birthPlace)}, ${Security.escapeHtml(t.birthDate)}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">5</td><td style="border:1px solid #000; padding:2.5px 6px;">Agama / Kewarganegaraan</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.religion||"Islam")} / ${Security.escapeHtml(t.citizenship||"WNI")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">6</td><td style="border:1px solid #000; padding:2.5px 6px;">Anak Ke- / Jumlah Saudara Kandung</td><td style="border:1px solid #000; padding:2.5px 6px;">Anak ke-${Security.escapeHtml(t.childOrder||1)} dari ${Security.escapeHtml(t.siblingsCount||1)} bersaudara</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">7</td><td style="border:1px solid #000; padding:2.5px 6px;">Berkebutuhan Khusus</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.specialNeeds||"Tidak Ada")}</td></tr>

              <tr><td colspan="3" style="border:1px solid #000; padding:3px 6px; font-weight:800;">B. KETERANGAN TEMPAT TINGGAL &amp; DATA PERIODIK KESEHATAN</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">8</td><td style="border:1px solid #000; padding:2.5px 6px;">Alamat Jalan, RT/RW, Dusun</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.address||"-")} RT ${Security.escapeHtml(t.rt||"-")} / RW ${Security.escapeHtml(t.rw||"-")} ${t.dusun?"(Dusun "+Security.escapeHtml(t.dusun)+")":""}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">9</td><td style="border:1px solid #000; padding:2.5px 6px;">Kelurahan / Kecamatan / Kode Pos</td><td style="border:1px solid #000; padding:2.5px 6px;">Kel. ${Security.escapeHtml(t.kelurahan||"-")}, Kec. ${Security.escapeHtml(t.kecamatan||"-")} \u2014 Kode Pos: ${Security.escapeHtml(t.postalCode||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">10</td><td style="border:1px solid #000; padding:2.5px 6px;">Jenis Tinggal / Alat Transportasi</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.livingWith||"Bersama Orang Tua")} / ${Security.escapeHtml(t.transport||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">11</td><td style="border:1px solid #000; padding:2.5px 6px;">Jarak ke Sekolah &amp; Waktu Tempuh</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.distanceToSchool||"-")} (${Security.escapeHtml(t.travelTimeMinutes||10)} menit)</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">12</td><td style="border:1px solid #000; padding:2.5px 6px;">Tinggi / Berat / Lingkar Kepala / Gol. Darah</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.heightCm||"-")} cm / ${Security.escapeHtml(t.weightKg||"-")} kg / ${Security.escapeHtml(t.headCircumferenceCm||"-")} cm / Gol. Darah: ${Security.escapeHtml(t.bloodType||"-")}</td></tr>

              <tr><td colspan="3" style="border:1px solid #000; padding:3px 6px; font-weight:800;">C. REGISTRASI &amp; KETERANGAN PENDIDIKAN SEBELUMNYA</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">13</td><td style="border:1px solid #000; padding:2.5px 6px;">Asal TK / PAUD / Sekolah Sebelumnya</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(t.previousSchool||"-")} (No. STTB/Surat: ${Security.escapeHtml(t.sttbNumber||"-")})</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">14</td><td style="border:1px solid #000; padding:2.5px 6px;">Diterima di Kelas / Tanggal / Jenis</td><td style="border:1px solid #000; padding:2.5px 6px;">Kelas ${Security.escapeHtml(t.classroom)} \u2022 Tanggal ${Security.escapeHtml(t.entryDate||"-")} (${Security.escapeHtml(t.entryType||"-")})</td></tr>

              <tr><td colspan="3" style="border:1px solid #000; padding:3px 6px; font-weight:800;">D. KETERANGAN ORANG TUA KANDUNG &amp; WALI (DAPODIK)</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">15</td><td style="border:1px solid #000; padding:2.5px 6px;">Nama Ayah / NIK / Tahun Lahir</td><td style="border:1px solid #000; padding:2.5px 6px;"><strong>${Security.escapeHtml(s.fatherName||"-")}</strong> / NIK: ${Security.escapeHtml(s.fatherNik||"-")} / Thn: ${Security.escapeHtml(s.fatherBirthYear||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">16</td><td style="border:1px solid #000; padding:2.5px 6px;">Pendidikan / Pekerjaan / Penghasilan / HP Ayah</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(s.fatherEducation||"-")} / ${Security.escapeHtml(s.fatherJob||"-")} (${Security.escapeHtml(s.fatherIncome||"-")}) \u2022 HP: ${Security.escapeHtml(s.fatherPhone||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">17</td><td style="border:1px solid #000; padding:2.5px 6px;">Nama Ibu / NIK / Tahun Lahir</td><td style="border:1px solid #000; padding:2.5px 6px;"><strong>${Security.escapeHtml(s.motherName||"-")}</strong> / NIK: ${Security.escapeHtml(s.motherNik||"-")} / Thn: ${Security.escapeHtml(s.motherBirthYear||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">18</td><td style="border:1px solid #000; padding:2.5px 6px;">Pendidikan / Pekerjaan / Penghasilan / HP Ibu</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(s.motherEducation||"-")} / ${Security.escapeHtml(s.motherJob||"-")} (${Security.escapeHtml(s.motherIncome||"-")}) \u2022 HP: ${Security.escapeHtml(s.motherPhone||"-")}</td></tr>
              <tr><td style="border:1px solid #000; padding:2.5px 6px; text-align:center;">19</td><td style="border:1px solid #000; padding:2.5px 6px;">Nama Wali / Hubungan / Pekerjaan / HP</td><td style="border:1px solid #000; padding:2.5px 6px;">${Security.escapeHtml(s.guardianName||"-")} (${Security.escapeHtml(s.guardianRelation||"-")}) \u2022 ${Security.escapeHtml(s.guardianJob||"-")} \u2022 HP: ${Security.escapeHtml(s.guardianPhone||"-")}</td></tr>
            </table>

            <div style="display:flex; justify-content:flex-end; margin-top:10px;">
              <div style="text-align:center; width:240px; font-size:10.5px;">
                <div>${Security.escapeHtml(r)}</div>
                <div>Kepala ${Security.escapeHtml(a.profile.schoolName)},</div>
                <div style="height:44px;"></div>
                <div style="font-weight:700; text-decoration:underline;">${Security.escapeHtml(a.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(a.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `,p=`
          <div class="p-1 text-[11px] leading-snug text-black ${e?"":"print-page-break"}">
            ${n}
            <div style="text-align:center; font-weight:800; font-size:13px; text-decoration:underline; text-transform:uppercase; margin:6px 0 8px 0;">
              LEMBAR BUKU INDUK PESERTA DIDIK \u2014 HALAMAN 2: REKAM DIDIK &amp; PERKEMBANGAN SISWA
            </div>

            <table style="width:100%; border-collapse:collapse; font-size:10.5px; margin-bottom:10px;">
              <tr>
                <td style="border:1px solid #000; padding:3px 6px; width:170px; font-weight:700;">Nama Peserta Didik</td>
                <td style="border:1px solid #000; padding:3px 6px; font-weight:800;">${Security.escapeHtml(t.fullName)}</td>
                <td style="border:1px solid #000; padding:3px 6px; width:120px; font-weight:700;">NIS / NISN</td>
                <td style="border:1px solid #000; padding:3px 6px;">${Security.escapeHtml(t.nis)} / ${Security.escapeHtml(t.nisn)}</td>
              </tr>
              <tr>
                <td style="border:1px solid #000; padding:3px 6px; font-weight:700;">Tempat, Tanggal Lahir</td>
                <td style="border:1px solid #000; padding:3px 6px;">${Security.escapeHtml(t.birthPlace)}, ${Security.escapeHtml(t.birthDate)}</td>
                <td style="border:1px solid #000; padding:3px 6px; font-weight:700;">Kelas / Status</td>
                <td style="border:1px solid #000; padding:3px 6px;">Kelas ${Security.escapeHtml(t.classroom)} (${Security.escapeHtml(t.status)})</td>
              </tr>
            </table>

            <div style="font-weight:800; font-size:10.5px; margin-bottom:4px;">E. RIWAYAT PERKEMBANGAN KELAS &amp; MUTASI PESERTA DIDIK</div>
            <table style="width:100%; border-collapse:collapse; font-size:10px; margin-bottom:12px;">
              <thead>
                <tr>
                  <th style="border:1px solid #000; padding:3px 5px; width:36px; text-align:center;">No</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:75px; text-align:center;">Tingkat</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:70px; text-align:center;">Rombel</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:95px; text-align:center;">Tahun Ajaran</th>
                  <th style="border:1px solid #000; padding:3px 5px;">Wali Kelas</th>
                  <th style="border:1px solid #000; padding:3px 5px;">Keterangan / Keputusan</th>
                </tr>
              </thead>
              <tbody>
                ${i.length===0?`
                  <tr><td colspan="6" style="border:1px solid #000; padding:4px 6px; text-align:center;">Belum ada riwayat kelas tercatat.</td></tr>
                `:i.map((d,m)=>`
                  <tr>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${m+1}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">Kelas ${Security.escapeHtml(d.level)}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${Security.escapeHtml(d.classroom)}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${Security.escapeHtml(d.year)}</td>
                    <td style="border:1px solid #000; padding:3px 5px;">${Security.escapeHtml(d.homeroom)}</td>
                    <td style="border:1px solid #000; padding:3px 5px;">${Security.escapeHtml(d.result)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>

            <div style="font-weight:800; font-size:10.5px; margin-bottom:4px;">F. REKAM NILAI RAPOR PESERTA DIDIK</div>
            <table style="width:100%; border-collapse:collapse; font-size:10px; margin-bottom:12px;">
              <thead>
                <tr>
                  <th style="border:1px solid #000; padding:3px 5px; width:90px; text-align:center;">Tahun Ajaran</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:75px; text-align:center;">Semester</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:60px; text-align:center;">Kelas</th>
                  <th style="border:1px solid #000; padding:3px 5px;">Rincian Nilai Mata Pelajaran</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:70px; text-align:center;">Rata-Rata</th>
                </tr>
              </thead>
              <tbody>
                ${l.length===0?`
                  <tr><td colspan="5" style="border:1px solid #000; padding:4px 6px; text-align:center;">Belum ada catatan nilai rapor.</td></tr>
                `:l.map(d=>`
                  <tr>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:700;">${Security.escapeHtml(d.year)}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${Security.escapeHtml(d.semester)}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${Security.escapeHtml(d.level||t.currentLevel)}</td>
                    <td style="border:1px solid #000; padding:3px 5px;">${Object.entries(d.scores||{}).map(([m,u])=>`${Security.escapeHtml(m)}: <strong>${Security.escapeHtml(u)}</strong>`).join(" \u2022 ")}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center; font-weight:800;">${Security.escapeHtml(d.avg)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>

            <div style="font-weight:800; font-size:10.5px; margin-bottom:4px;">G. CATATAN PRESTASI &amp; PENGHARGAAN PESERTA DIDIK</div>
            <table style="width:100%; border-collapse:collapse; font-size:10px; margin-bottom:14px;">
              <thead>
                <tr>
                  <th style="border:1px solid #000; padding:3px 5px; width:36px; text-align:center;">No</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:85px; text-align:center;">Tanggal</th>
                  <th style="border:1px solid #000; padding:3px 5px;">Nama Kejuaraan / Prestasi</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:95px; text-align:center;">Tingkat</th>
                  <th style="border:1px solid #000; padding:3px 5px; width:130px;">Penyelenggara</th>
                </tr>
              </thead>
              <tbody>
                ${c.length===0?`
                  <tr><td colspan="5" style="border:1px solid #000; padding:4px 6px; text-align:center;">Belum ada catatan prestasi.</td></tr>
                `:c.map((d,m)=>`
                  <tr>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${m+1}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${Security.escapeHtml(d.date||"-")}</td>
                    <td style="border:1px solid #000; padding:3px 5px; font-weight:700;">${Security.escapeHtml(d.title||"-")}</td>
                    <td style="border:1px solid #000; padding:3px 5px; text-align:center;">${Security.escapeHtml(d.level||"-")}</td>
                    <td style="border:1px solid #000; padding:3px 5px;">${Security.escapeHtml(d.organizer||"-")}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>

            <div style="display:flex; justify-content:flex-end; margin-top:14px;">
              <div style="text-align:center; width:240px; font-size:10.5px;">
                <div>${Security.escapeHtml(r)}</div>
                <div>Kepala ${Security.escapeHtml(a.profile.schoolName)},</div>
                <div style="height:48px;"></div>
                <div style="font-weight:700; text-decoration:underline;">${Security.escapeHtml(a.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(a.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `;return o+p},printBukuIndukA4(a){const t=this.getActiveTenantDB();if(!t)return;const e=t.students.find(s=>s.studentId===a);e&&this.executePrintArea(this.buildSingleStudentBukuIndukSheetHtml(t,e,!0))},printBatchBukuIndukA4(a="ALL"){const t=this.getActiveTenantDB();if(!t)return;const e=(t.students||[]).filter(n=>{if(!a||a==="ALL")return!0;if(a.startsWith("LEVEL_")){const r=Number(a.replace("LEVEL_",""));return Number(n.currentLevel)===r}return String(n.classroom).toUpperCase()===String(a).toUpperCase()});if(e.length===0){this.toast("Tidak ada peserta didik pada tingkat kelas yang dipilih untuk dicetak.","error");return}const s=e.map((n,r)=>this.buildSingleStudentBukuIndukSheetHtml(t,n,r===e.length-1)).join("");this.executePrintArea(s)},async saveOwnerSettings(a){a.preventDefault();const t=new FormData(a.target),e=Security.sanitizeInput(t.get("platformName")),s=Security.normalizeWhatsappNumber(t.get("ownerWhatsapp")),n=Security.sanitizeInput(t.get("googleOauthClientId")||""),r=Security.sanitizeInput(t.get("ownerName"));if(this.state.ownerLogoLockUntil=Date.now()+2e4,MockStore.centralDB.ownerConfig.platformName=e,MockStore.centralDB.ownerConfig.ownerWhatsapp=s,MockStore.centralDB.ownerConfig.googleOauthClientId=n,MockStore.centralDB.ownerConfig.ownerName=r,this.persistSaaSState(),this.applyPlatformBranding(),this.updateShellBranding(),!IS_PREVIEW){try{await this.apiCall("saveOwnerConfig","central",{platformName:e,ownerWhatsapp:s,googleOauthClientId:n,ownerName:r,platformLogoDataUrl:MockStore.centralDB.ownerConfig.platformLogoDataUrl||""}),this.toast("Pengaturan Owner & OAuth 2.0 Client ID berhasil disimpan permanen!","success")}catch(i){this.toast("Gagal menyimpan ke Central DB: "+i.message,"error")}return}this.toast("Pengaturan Owner & OAuth 2.0 Client ID berhasil disimpan permanen!","success")},saveClientBasicSettings(a){a.preventDefault();const t=this.getActiveTenantDB();if(!t)return;const e=new FormData(a.target);t.profile.tenantName=Security.sanitizeInput(e.get("tenantName")),t.profile.schoolName=Security.sanitizeInput(e.get("schoolName")).toUpperCase(),this.persistSaaSState(),this.pushActiveTenantToGAS(),this.updateShellBranding(),this.toast("Pengaturan sekolah berhasil disimpan.","success")},triggerBackup(){const a=this.getActiveTenantDB(),t=this.getActiveTenantMeta();if(!a||!t)return;const e=new Blob([JSON.stringify(Security.stripSensitiveState(a),null,2)],{type:"application/json"}),s=URL.createObjectURL(e),n=document.createElement("a");n.href=s,n.download=`Backup_${t.dbCode}_${new Date().toISOString().slice(0,10)}.json`,n.click(),URL.revokeObjectURL(s),this.toast("File cadangan database JSON berhasil diunduh.","success")},buildKopSuratHtml(a){const t=a||{},e=t.logoLeftDataUrl||"",s=t.logoRightDataUrl||t.logoLeftDataUrl||"";return`
          <table style="width:100%; border-bottom: 3px double #000; padding-bottom: 8px; margin-bottom: 12px; border-collapse: collapse;">
            <tr>
              <td style="width:72px; text-align:left; vertical-align:middle;">
                ${e?`<img src="${Security.safeImgSrc(e)}" style="width:64px; height:64px; object-fit:contain;" />`:""}
              </td>
              <td style="text-align:center; vertical-align:middle; padding: 0 8px;">
                <div style="font-size:12px; font-weight:700; text-transform:uppercase;">${Security.escapeHtml(t.kopHeader1||"")}</div>
                <div style="font-size:13px; font-weight:800; text-transform:uppercase;">${Security.escapeHtml(t.kopHeader2||"")}</div>
                <div style="font-size:16px; font-weight:900; text-transform:uppercase; letter-spacing:0.4px;">${Security.escapeHtml(t.schoolName||"")}</div>
                <div style="font-size:10px; margin-top:2px;">${Security.escapeHtml(t.kopSubText||t.address||"")}</div>
              </td>
              <td style="width:72px; text-align:right; vertical-align:middle;">
                ${s?`<img src="${Security.safeImgSrc(s)}" style="width:64px; height:64px; object-fit:contain;" />`:""}
              </td>
            </tr>
          </table>
        `},executePrintArea(a){if(this.state.isPrinting)return;this.state.isPrinting=!0;const t=document.getElementById("print-area"),e=document.getElementById("saas-fullscreen-root");if(!t){this.state.isPrinting=!1;return}t.innerHTML=a,t.classList.remove("hidden"),document.body.appendChild(t);const s=()=>{t.classList.add("hidden"),t.innerHTML="",e&&e.appendChild(t),this.state.isPrinting=!1,window.removeEventListener("afterprint",s)};window.addEventListener("afterprint",s),setTimeout(()=>{window.print(),setTimeout(s,1200)},120)},printStudentListReport(a){const t=this.getActiveTenantDB();if(!t)return;const e=a==="ALL"||!a?[1,2,3,4,5,6]:[Number(a)],s=this.buildKopSuratHtml(t.profile),n=this.formatTempatTanggalTtd(t.profile.district),r=this.activeAcademicYearName(t)||this.state.academicYear,i=(t.students||[]).filter(p=>p.status==="AKTIF"),l=e.map(p=>({lvl:p,rows:this.sortStudentsByNis(i.filter(d=>this.studentLevel(d)===p))})).filter(p=>p.rows.length>0);if(l.length===0){this.toast("Tidak ada peserta didik aktif pada tingkat kelas yang dipilih.","info");return}const c=e.length===1?`TINGKAT KELAS ${e[0]}`:"SEMUA TINGKAT KELAS",o=`
          <div class="p-2 text-xs">
            ${s}
            <div class="text-center font-extrabold text-sm underline uppercase my-3">DAFTAR PESERTA DIDIK</div>
            <div class="text-center text-[11px] mb-3">Tahun Ajaran ${Security.escapeHtml(r)} \u2022 ${Security.escapeHtml(c)}</div>
            ${l.map((p,d)=>{const m=Array.from(new Set(p.rows.map(u=>this.nisCohortKey(u.nis)))).filter(u=>u!=="0000");return`
              <div style="${d>0?"page-break-before:always;":""}">
                ${d>0?s:""}
                <div class="font-bold text-[11px] mb-1">KELAS ${p.lvl}${m.length?" \u2014 Angkatan NIS "+m.map(u=>Security.escapeHtml(u)).join(", "):""} (${p.rows.length} peserta didik)</div>
                <table class="w-full border-collapse border border-black text-[11px] mb-4">
                  <thead>
                    <tr>
                      <th class="border border-black px-2 py-1 w-10">No</th>
                      <th class="border border-black px-2 py-1">NIS</th>
                      <th class="border border-black px-2 py-1">NISN</th>
                      <th class="border border-black px-2 py-1">Nama Peserta Didik</th>
                      <th class="border border-black px-2 py-1 w-16">Kelas</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${p.rows.map((u,h)=>`
                      <tr>
                        <td class="border border-black px-2 py-1 text-center">${h+1}</td>
                        <td class="border border-black px-2 py-1 font-mono">${Security.escapeHtml(u.nis||"-")}</td>
                        <td class="border border-black px-2 py-1 font-mono">${Security.escapeHtml(u.nisn||"-")}</td>
                        <td class="border border-black px-2 py-1 font-bold">${Security.escapeHtml(u.fullName)}</td>
                        <td class="border border-black px-2 py-1 text-center">${Security.escapeHtml(u.classroom||"-")}</td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>`}).join("")}
            <div class="flex justify-end mt-6">
              <div class="text-center w-64">
                <div>${Security.escapeHtml(n)}</div>
                <div>Kepala ${Security.escapeHtml(t.profile.schoolName)},</div>
                <div class="h-16"></div>
                <div class="font-bold underline">${Security.escapeHtml(t.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(t.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `;this.executePrintArea(o)},printRegisterIndukA4(){const a=this.getActiveTenantDB();if(!a)return;const t=this.buildKopSuratHtml(a.profile),e=this.formatTempatTanggalTtd(a.profile.district),s=`
          <div class="p-2 text-xs">
            ${t}
            <div class="text-center font-extrabold text-sm underline uppercase my-3">REGISTER BUKU INDUK PESERTA DIDIK (${Security.escapeHtml(this.state.academicYear)})</div>
            <table class="w-full border-collapse border border-black text-[10px]">
              <thead>
                <tr>
                  <th class="border border-black px-2 py-1">No</th>
                  <th class="border border-black px-2 py-1">NIS</th>
                  <th class="border border-black px-2 py-1">NISN</th>
                  <th class="border border-black px-2 py-1">Nama Lengkap</th>
                  <th class="border border-black px-2 py-1">L/P</th>
                  <th class="border border-black px-2 py-1">Tempat, Tgl Lahir</th>
                  <th class="border border-black px-2 py-1">Kelas</th>
                  <th class="border border-black px-2 py-1">Nama Ayah / Ibu</th>
                  <th class="border border-black px-2 py-1">Status</th>
                </tr>
              </thead>
              <tbody>
                ${a.students.map((n,r)=>`
                  <tr>
                    <td class="border border-black px-2 py-1 text-center">${r+1}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.nis)}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.nisn)}</td>
                    <td class="border border-black px-2 py-1 font-bold">${Security.escapeHtml(n.fullName)}</td>
                    <td class="border border-black px-2 py-1 text-center">${Security.escapeHtml(n.gender)}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.birthPlace)}, ${Security.escapeHtml(n.birthDate)}</td>
                    <td class="border border-black px-2 py-1 text-center">${Security.escapeHtml(n.classroom)}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.family?.fatherName||"-")} / ${Security.escapeHtml(n.family?.motherName||"-")}</td>
                    <td class="border border-black px-2 py-1">${Security.escapeHtml(n.status)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
            <div class="flex justify-end mt-6">
              <div class="text-center w-64">
                <div>${Security.escapeHtml(e)}</div>
                <div>Kepala ${Security.escapeHtml(a.profile.schoolName)},</div>
                <div class="h-16"></div>
                <div class="font-bold underline">${Security.escapeHtml(a.profile.headmasterName)}</div>
                <div>NIP. ${Security.escapeHtml(a.profile.headmasterNIP||"-")}</div>
              </div>
            </div>
          </div>
        `;this.executePrintArea(s)},openModal(a,t,e="",s="max-w-2xl"){const n=document.getElementById("universal-modal"),r=document.getElementById("universal-modal-card"),i=document.getElementById("modal-title"),l=document.getElementById("modal-body"),c=document.getElementById("modal-footer");!n||!r||(r.className=`bg-white rounded-2xl shadow-2xl ${s} w-full max-h-[90vh] overflow-hidden flex flex-col border border-slate-100`,i&&(i.textContent=a),l&&(l.innerHTML=t),c&&(c.innerHTML=e),n.classList.remove("hidden"),n.classList.add("flex"),this.renderIcons())},closeModal(){const a=document.getElementById("universal-modal");a&&(a.classList.add("hidden"),a.classList.remove("flex"))},enhancePasswordFields(a){const t='<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',e='<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>';(a||document).querySelectorAll('input[type="password"]:not([data-eye])').forEach(s=>{s.setAttribute("data-eye","1");const n=s.parentElement;if(!n||n.querySelector('button[onclick*="togglePassword"]'))return;const r=document.createElement("div");r.className="relative",n.insertBefore(r,s),r.appendChild(s),s.style.paddingRight="2.75rem";const i=document.createElement("button");i.type="button",i.className="pwd-eye-btn absolute top-1/2 -translate-y-1/2 right-3 p-1 text-slate-400 hover:text-blue-600",i.title="Lihat / sembunyikan kata sandi",i.setAttribute("aria-label","Lihat atau sembunyikan kata sandi"),i.setAttribute("aria-pressed","false"),i.innerHTML=t,i.addEventListener("click",()=>{const l=s.type==="password";s.type=l?"text":"password",i.innerHTML=l?e:t,i.setAttribute("aria-pressed",String(l))}),r.appendChild(i)})},_dismissToast(a){if(!a||a.classList.contains("is-leaving"))return;a.classList.add("is-leaving"),a.style.transform="",a.style.opacity="";const t=()=>{a.parentNode&&a.parentNode.removeChild(a)};a.addEventListener("animationend",t,{once:!0}),setTimeout(t,450)},setBusy(a,t,e){typeof a=="string"&&(a=document.getElementById(a)),a&&(t?(a.dataset.idleHtml||(a.dataset.idleHtml=a.innerHTML),a.disabled=!0,a.setAttribute("aria-busy","true"),a.innerHTML='<span class="btn-spinner"></span><span>'+Security.escapeHtml(e||"Memproses...")+"</span>"):(a.dataset.idleHtml&&(a.innerHTML=a.dataset.idleHtml,delete a.dataset.idleHtml),a.disabled=!1,a.removeAttribute("aria-busy")))},netStart(){this._netCount=(this._netCount||0)+1;let a=document.getElementById("net-progress");a||(a=document.createElement("div"),a.id="net-progress",document.body.appendChild(a)),a.classList.add("on")},netEnd(){if(this._netCount=Math.max(0,(this._netCount||1)-1),this._netCount===0){const a=document.getElementById("net-progress");a&&a.classList.remove("on")}},ensureChart(a){if(typeof Chart<"u"){a();return}this._chartLoading||(this._chartLoading=new Promise((t,e)=>{const s=document.createElement("script");s.src="vendor/chart-4.4.7.umd.js",s.onload=t,s.onerror=()=>{this._chartLoading=null,e(new Error("load"))},document.head.appendChild(s)})),this._chartLoading.then(a).catch(()=>{})},toast(a,t="info"){const e=document.getElementById("toast-container");if(!e)return;const s=String(a??""),n=["success","error","warning","info"].includes(t)?t:"info",r={success:["Berhasil","check-circle-2"],error:["Gagal","alert-circle"],warning:["Perhatian","alert-triangle"],info:["Informasi","info"]},i=n+"|"+s,l=Math.min(9e3,Math.max(3500,2600+s.length*45))+(n==="error"?1500:0),c=Array.from(e.children).filter(x=>!x.classList.contains("is-leaving"));for(const x of c)if(x.dataset.toastKey===i){const A=(Number(x.dataset.count)||1)+1;x.dataset.count=String(A);const k=x.querySelector(".toast-count");k&&(k.textContent="\xD7"+A,k.hidden=!1),x.classList.remove("toast-bump"),x.offsetWidth,x.classList.add("toast-bump"),x._restart&&x._restart();return}c.length>=4&&this._dismissToast(c[0]);const o=document.createElement("div");o.className="toast-card toast-"+n,o.dataset.toastKey=i,o.dataset.count="1",o.setAttribute("role",n==="error"?"alert":"status"),o.innerHTML=`
          <div class="toast-icon"><i data-lucide="${r[n][1]}" class="w-[18px] h-[18px]"></i></div>
          <div class="min-w-0 flex-1">
            <div class="toast-title">${r[n][0]}<span class="toast-count" hidden></span></div>
            <div class="toast-msg">${Security.escapeHtml(s)}</div>
          </div>
          <button type="button" class="toast-close" aria-label="Tutup notifikasi"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
          <div class="toast-progress"><span></span></div>
        `,e.appendChild(o);const p=o.querySelector(".toast-progress > span");p.style.animationDuration=l+"ms";let d=l,m=0,u=null;const h=()=>{m=Date.now(),clearTimeout(u),u=setTimeout(()=>this._dismissToast(o),Math.max(300,d)),o.classList.remove("is-paused")},g=()=>{clearTimeout(u),d-=Date.now()-m,o.classList.add("is-paused")};o._restart=()=>{d=l,p.style.animation="none",p.offsetWidth,p.style.animation="",p.style.animationDuration=l+"ms",h()},o.addEventListener("mouseenter",g),o.addEventListener("mouseleave",h),o.querySelector(".toast-close").addEventListener("click",x=>{x.stopPropagation(),this._dismissToast(o)});let v=null,b=0;o.addEventListener("pointerdown",x=>{x.target.closest&&x.target.closest(".toast-close")||(v=x.clientX,b=0,g())}),o.addEventListener("pointermove",x=>{v!==null&&(b=x.clientX-v,o.style.transform="translateX("+b+"px)",o.style.opacity=String(Math.max(.25,1-Math.abs(b)/260)))});const S=()=>{if(v===null)return;const x=b;v=null,Math.abs(x)>90?this._dismissToast(o):(o.style.transform="",o.style.opacity="",h())};o.addEventListener("pointerup",S),o.addEventListener("pointercancel",S),h(),this.renderIcons()}};window.addEventListener("DOMContentLoaded",()=>{App.init()});
