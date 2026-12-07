"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, Bell, CalendarDays, Check,
  ChevronRight, Clock3, Flame, Grid2X2, Home, MapPin,
  Menu, Plus, Search, ShieldCheck, Sparkles, Trash2, Trophy, UserRound,
  Users, X, Zap, LogOut, ChartNoAxesCombined, Medal, CircleUserRound
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Match, SportId, UserProfile } from "@/lib/types";
import CricketWorkspace from "@/components/CricketWorkspace";
import {
  addActivity, clearProfile, deleteDemoMatch, ensureUserInPlayers,
  readActivity, readMatches, readProfile, readTeams, saveMatches, saveProfile
} from "@/lib/demo-store";
import { getSupabase, getSupabaseHost, isSupabaseConfigured } from "@/lib/supabase";
import { loadCommunityData } from "@/lib/shared-data";

type Page = "home" | "sports" | "matches" | "activity" | "profile" | "cricket" | "score" | "teams" | "players" | "community";
type Modal = "create" | "join" | null;

const sportCards: {id:SportId;name:string;sub:string;emoji:string;tag:string;className:string}[] = [
  {id:"cricket",name:"Cricket",sub:"Every run tells a story",emoji:"🏏",tag:"READY TO PLAY",className:"sport-cricket"},
  {id:"football",name:"Football",sub:"Own every minute",emoji:"⚽",tag:"COMING NEXT",className:"sport-football"},
  {id:"badminton",name:"Badminton",sub:"Fast. Fierce. Focused.",emoji:"🏸",tag:"COMING NEXT",className:"sport-badminton"},
  {id:"basketball",name:"Basketball",sub:"Rise above",emoji:"🏀",tag:"COMING NEXT",className:"sport-basketball"},
  {id:"tennis",name:"Tennis",sub:"Make every point count",emoji:"🎾",tag:"COMING NEXT",className:"sport-tennis"}
];

const initialMatch: Omit<Match,"id"|"host"|"hostId"|"players"|"status"|"scoreA"|"wicketsA"|"oversA"|"scoreB"|"wicketsB"|"oversB"> = {
  title:"", venue:"", date:"2026-12-13", time:"07:00", format:"T20", overs:20,
  sport:"cricket", maxPlayers:22, teamA:"", teamB:""
};

function Brand({small=false}:{small?:boolean}) {
  return <div className={`brand-lockup ${small?"brand-small":""}`}>
    <Image src="/brand/skor-mark.png" alt="SKOR" width={small?38:48} height={small?38:48} priority />
    <div><strong>SK<span>Ø</span>R</strong>{!small && <small>SCORE. RISE. REPEAT.</small>}</div>
  </div>;
}

function Button({children,onClick,variant="primary",className="",type="button",disabled=false}:{children:React.ReactNode;onClick?:()=>void;variant?:"primary"|"secondary"|"ghost";className?:string;type?:"button"|"submit";disabled?:boolean}) {
  return <button type={type} disabled={disabled} onClick={onClick} className={`btn btn-${variant} ${className}`}>{children}</button>;
}

function IconButton({children,onClick,label}:{children:React.ReactNode;onClick:()=>void;label:string}) {
  return <button className="icon-btn" onClick={onClick} aria-label={label}>{children}</button>;
}

export default function SkorApp() {
  const [page,setPage] = useState<Page>("home");
  const [modal,setModal] = useState<Modal>(null);
  const [profile,setProfile] = useState<UserProfile|null>(null);
  const [matches,setMatches] = useState<Match[]>([]);
  const [activity,setActivity] = useState<{id:string;message:string;at:string}[]>([]);
  const [booted,setBooted] = useState(false);
  const [screen,setScreen] = useState<"splash"|"phone"|"otp"|"profile"|"app">("splash");
  const [phone,setPhone] = useState("");
  const [otp,setOtp] = useState("");
  const [otpMessage,setOtpMessage] = useState("");
  const [demoPhone,setDemoPhone] = useState("");
  const [profileName,setProfileName] = useState("");
  const [fullName,setFullName] = useState("");
  const [city,setCity] = useState("");
  const [favouriteSport,setFavouriteSport] = useState<SportId>("cricket");
  const [form,setForm] = useState(initialMatch);
  const [cricketTeams,setCricketTeams] = useState<{id:string;name:string}[]>([]);
  const [teamAId,setTeamAId] = useState("");
  const [teamBId,setTeamBId] = useState("");
  const [selectedMatch,setSelectedMatch] = useState<string|null>(null);
  const [search,setSearch] = useState("");
  const [toast,setToast] = useState("");
  const [sidebarOpen,setSidebarOpen] = useState(false);

  // Supabase anonymous Auth gives demo-OTP users a real, persistent database
  // session without sending SMS. The entered phone is stored as unverified data.
  const refreshCommunityData = useCallback(async (userId?: string) => {
    if (!isSupabaseConfigured) {
      setMatches(readMatches());
      setActivity(readActivity());
      return;
    }
    const supabase = getSupabase();
    if (!supabase || !userId) return;
    const data = await loadCommunityData(supabase, userId);
    setMatches(data.matches);
    setActivity(data.activity);
    if (data.ownProfile) {
      const { data: privateRow } = await supabase.from("user_private").select("phone_e164").eq("user_id", userId).maybeSingle();
      data.ownProfile.phone = privateRow?.phone_e164 || "";
      setProfile(data.ownProfile);
      setScreen("app");
    } else {
      setScreen("profile");
    }
  }, []);

  useEffect(()=>{
    let alive = true;
    async function restoreSession() {
      if (isSupabaseConfigured) {
        const supabase = getSupabase();
        const { data: { session } } = await supabase!.auth.getSession();
        if (!alive) return;
        if (session?.user) {
          try {
            const data = await loadCommunityData(supabase!, session.user.id);
            if (!alive) return;
            setMatches(data.matches);
            setActivity(data.activity);
            if (data.ownProfile) {
              const { data: privateRow } = await supabase!.from("user_private").select("phone_e164").eq("user_id", session.user.id).maybeSingle();
              data.ownProfile.phone = privateRow?.phone_e164 || "";
              setProfile(data.ownProfile);
              setScreen("app");
            } else {
              setDemoPhone(window.localStorage.getItem("skor.pending_phone") || "");
              setScreen("profile");
            }
          } catch (error) {
            console.error("Unable to load SKOR community data", error);
            setOtpMessage("Couldn't load SKOR data. Check your database migration and RLS policies.");
            setScreen("phone");
          }
        } else {
          setScreen("phone");
        }
      } else {
        setMatches(readMatches());
        setActivity(readActivity());
        const p = readProfile();
        if (p) {
          ensureUserInPlayers(p);
          setProfile(p);
          setScreen("app");
        } else {
          setScreen("phone");
        }
      }
      if (alive) setBooted(true);
    }
    restoreSession();
    const auth = isSupabaseConfigured ? getSupabase()?.auth.onAuthStateChange(async (_event, session) => {
      if (!alive) return;
      if (!session) { setProfile(null); setScreen("phone"); }
    }) : null;
    return () => { alive = false; auth?.data.subscription.unsubscribe(); };
  },[]);

  // Realtime keeps match lists and live scores in sync across signed-in users and tabs.
  useEffect(()=>{
    if (!profile?.id) return;
    if (!isSupabaseConfigured) {
      const onStorage = () => { void refreshCommunityData(profile.id); };
      window.addEventListener("storage", onStorage);
      return () => window.removeEventListener("storage", onStorage);
    }
    const supabase = getSupabase();
    if (!supabase) return;
    const channel = supabase.channel("skor-community-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "matches" }, () => { void refreshCommunityData(profile.id); })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_innings" }, () => { void refreshCommunityData(profile.id); })
      .on("postgres_changes", { event: "*", schema: "public", table: "match_participants" }, () => { void refreshCommunityData(profile.id); })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [profile?.id, refreshCommunityData]);

  useEffect(()=>{
    if (modal !== "create") return;
    if (isSupabaseConfigured) {
      getSupabase()?.from("teams").select("id,name").eq("sport_id","cricket").eq("is_public",true).order("name")
        .then(({data,error})=>{ if(error) console.error("Unable to load cricket teams",error); else setCricketTeams(data || []); });
    } else {
      setCricketTeams(readTeams().map(t => ({ id: t.id, name: t.name })));
    }
  },[modal]);

  useEffect(()=>{
    if(!toast) return;
    const t=window.setTimeout(()=>setToast(""),2600);
    return ()=>window.clearTimeout(t);
  },[toast]);

  const currentMatch =
    matches.find(m => m.id === selectedMatch) ||
    matches.find(m => m.hostId && profile?.id && m.hostId === profile.id && m.status !== "completed") ||
    matches.find(m => m.status === "live") ||
    matches[0] ||
    null;
  const upcoming = matches.filter(m=>m.status==="upcoming");
  const filteredMatches = useMemo(()=>matches.filter(m=>(m.title+" "+m.venue+" "+m.host).toLowerCase().includes(search.toLowerCase())),[matches,search]);

  async function notify(message:string) {
    setToast(message);
    if (isSupabaseConfigured && profile) {
      const supabase = getSupabase();
      const { error } = await supabase!.from("activity_events").insert({
        actor_id: profile.id, event_type: "community_update", entity_type: "user",
        entity_id: profile.id, payload: { message }, visibility: "public"
      });
      if (!error) {
        const { data } = await supabase!.from("activity_events").select("id, payload, created_at").eq("visibility", "public").order("created_at", { ascending: false }).limit(30);
        setActivity((data || []).map((x: { id: string; payload: { message?: string } | null; created_at: string })=>({id:x.id,message:x.payload?.message || "Community update",at:x.created_at})));
      } else console.error("Activity save failed", error);
    } else {
      addActivity(message); setActivity(readActivity());
    }
  }
  async function startPhoneFlow() {
    if(phone.replace(/\D/g,"").length!==10){setOtpMessage("Enter a valid 10-digit mobile number.");return;}
    const phoneE164 = "+91" + phone;
    setDemoPhone(phoneE164);
    window.localStorage.setItem("skor.pending_phone", phoneE164);
    setOtpMessage("");
    // Dummy OTP mode: no SMS request is made and no Twilio credits are used.
    setScreen("otp");
  }
  async function verifyOtp() {
    if(otp!=="123456"){setOtpMessage("That code doesn't match. Your SKOR demo OTP is 123456.");return;}
    setOtpMessage("");
    if (isSupabaseConfigured) {
      const supabase = getSupabase();
      const { error } = await supabase!.auth.signInAnonymously({ options: { data: { app: "SKOR", auth_mode: "demo_otp" } } });
      if (error) {
        const msg = error.message || "Unable to sign in.";
        if (/anonymous/i.test(msg)) {
          setOtpMessage(`${msg} Enable Anonymous Sign-Ins in Supabase Authentication settings.`);
        } else if (/failed to fetch|network|load failed/i.test(msg)) {
          const host = getSupabaseHost();
          setOtpMessage(
            `Could not reach Supabase (${host || "invalid URL"}). Check that NEXT_PUBLIC_SUPABASE_URL is an active https://...supabase.co project (not paused or localhost) and isn't blocked by a browser extension or network.`
          );
        } else {
          setOtpMessage(msg);
        }
        return;
      }
      const { data: { user } } = await supabase!.auth.getUser();
      if (user) {
        const { data: row } = await supabase!.from("user_profiles").select("*").eq("id", user.id).maybeSingle();
        if (row) {
          const { data: privateRow } = await supabase!.from("user_private").select("phone_e164").eq("user_id", user.id).maybeSingle();
          const p:UserProfile={id:row.id,phone:privateRow?.phone_e164 || demoPhone,profileName:row.profile_name,fullName:row.full_name||"",city:row.city||"",favouriteSport:row.favourite_sport_id||"cricket",createdAt:row.created_at};
          setProfile(p); setScreen("app"); await refreshCommunityData(user.id); return;
        }
      }
    }
    setScreen("profile");
  }
  async function saveNewProfile(e:React.FormEvent) {
    e.preventDefault();
    const handle=profileName.trim().toLowerCase().replace(/\s+/g,"");
    if(!/^[a-z0-9_]{3,20}$/.test(handle)){setToast("Use 3–20 letters, numbers or underscores.");return;}
    const p:UserProfile={id:crypto.randomUUID(),phone:demoPhone,profileName:handle,fullName:fullName.trim(),city:city.trim(),favouriteSport,createdAt:new Date().toISOString()};
    if(isSupabaseConfigured) {
      const supabase=getSupabase();
      const {data:{user}}=await supabase!.auth.getUser();
      if(!user){setToast("Your demo session expired. Please verify again.");setScreen("phone");return;}
      const {error}=await supabase!.from("user_profiles").upsert({id:user.id,profile_name:handle,full_name:p.fullName||null,city:p.city||null,favourite_sport_id:favouriteSport});
      if(error){setToast(error.code==="23505"?"That username is already taken.":error.message);return;}
      const {error:privateError}=await supabase!.from("user_private").upsert({user_id:user.id,phone_e164:demoPhone||null,phone_verified_at:null});
      if(privateError){setToast(privateError.message);return;}
      p.id=user.id;
      window.localStorage.removeItem("skor.pending_phone");
      setProfile(p);setScreen("app");await refreshCommunityData(user.id);await notify("joined the SKOR community");
      return;
    }
    saveProfile(p);setProfile(p);setScreen("app");notify("Your SKOR profile is ready. Welcome to the community!");
  }
  async function signOut() {
    if(isSupabaseConfigured) await getSupabase()?.auth.signOut();
    clearProfile();window.localStorage.removeItem("skor.pending_phone");setProfile(null);setScreen("phone");setPage("home");setToast("You have signed out.");
  }
  async function createMatch(e:React.FormEvent) {
    e.preventDefault();
    if(!profile) return;
    if (!teamAId || !teamBId || teamAId === teamBId) { setToast("Select two different teams from your saved Teams directory."); return; }
    const selectedTeamA = cricketTeams.find(t => t.id === teamAId);
    const selectedTeamB = cricketTeams.find(t => t.id === teamBId);
    if (!selectedTeamA || !selectedTeamB) { setToast("Select valid teams from the Teams list."); return; }
    if (isSupabaseConfigured) {
      const supabase=getSupabase();
      const { data: { user } } = await supabase!.auth.getUser();
      if (!user) { setToast("Please sign in again to create a match."); return; }
      const startsAt = new Date(`${form.date}T${form.time}:00+05:30`).toISOString();
      const { data: row, error } = await supabase!.from("matches").insert({
        sport_id:form.sport,title:form.title,venue_name:form.venue,created_by:user.id,starts_at:startsAt,
        match_format:form.format,overs_per_innings:form.overs,max_players:form.maxPlayers,
        team_a_name:selectedTeamA.name,team_b_name:selectedTeamB.name,team_a_id:teamAId,team_b_id:teamBId,status:"upcoming",visibility:"public"
      }).select("id").single();
      if(error||!row){setToast(error?.message||"Unable to create match.");return;}
      await refreshCommunityData(user.id);setModal(null);setForm(initialMatch);setTeamAId("");setTeamBId("");setSelectedMatch(row.id);setPage("score");await notify(`created ${form.title}`);return;
    }
    const m:Match={
      ...form,
      id:`SKR-${Math.floor(1000+Math.random()*9000)}`,
      host:profile.profileName,
      hostId:profile.id,
      players:[profile.profileName],
      status:"upcoming",
      teamA:selectedTeamA.name,
      teamB:selectedTeamB.name,
      teamAId,
      teamBId,
      scoreA:0,wicketsA:0,oversA:0,scoreB:0,wicketsB:0,oversB:0
    };
    const next=[m,...matches];setMatches(next);saveMatches(next);setModal(null);setForm(initialMatch);setTeamAId("");setTeamBId("");setSelectedMatch(m.id);setPage("score");notify(`Match "${m.title}" created. Confirm Playing XI to start scoring.`);
  }
  async function deleteMatchFromList(m: Match) {
    if (!profile || m.hostId !== profile.id) return;
    if (!window.confirm(`Delete "${m.title}"? This permanently removes its innings and ball-by-ball scorecard.`)) return;
    if (isSupabaseConfigured) {
      const supabase = getSupabase();
      const { data: { user } } = await supabase!.auth.getUser();
      if (!user || user.id !== m.hostId) { setToast("Only the match creator can delete this match."); return; }
      const { error } = await supabase!.from("matches").delete().eq("id", m.id).eq("created_by", user.id);
      if (error) { setToast(`Could not delete match: ${error.message}`); return; }
      await refreshCommunityData(user.id);
      if (selectedMatch === m.id) setSelectedMatch(null);
      await notify(`deleted ${m.title}`);
      return;
    }
    if (deleteDemoMatch(m.id, profile.id)) {
      setMatches(readMatches());
      if (selectedMatch === m.id) setSelectedMatch(null);
      notify(`Match "${m.title}" deleted.`);
    }
  }
  async function joinMatch(m:Match) {
    if(!profile) return;
    if(m.players.includes(profile.profileName)){setToast("You're already in this match.");return;}
    if(m.players.length>=m.maxPlayers){setToast("This match is full.");return;}
    if(isSupabaseConfigured) {
      const supabase=getSupabase();
      const { error } = await supabase!.from("match_participants").insert({match_id:m.id,user_id:profile.id,participant_role:"player",status:"confirmed"});
      if(error){setToast(error.code==="23505"?"You're already in this match.":error.message);return;}
      await refreshCommunityData(profile.id);setModal(null);await notify(`joined ${m.title}`);return;
    }
    const next=matches.map(x=>x.id===m.id?{...x,players:[...x.players,profile.profileName]}:x);
    setMatches(next);saveMatches(next);setModal(null);notify(`You joined ${m.title}.`);
  }
  function go(p:Page){setPage(p);setSidebarOpen(false);}
  function openMatch(m:Match){setSelectedMatch(m.id);setPage("score");}
  if(!booted) return <div className="boot-screen"><Brand/><div className="loader-line"/></div>;

  if(screen==="splash") return <main className="splash-screen">
    <div className="splash-light splash-light-a"/><div className="splash-light splash-light-b"/>
    <div className="splash-head"><span>THE HOME OF EVERY GAME</span><span className="live-label"><i/> YOUR SPORTS COMMUNITY</span></div>
    <motion.div className="splash-main" initial={{opacity:0,y:22}} animate={{opacity:1,y:0}} transition={{duration:.8,ease:"easeOut"}}>
      <Image src="/brand/skor-mark.png" alt="SKOR mark" width={116} height={116} priority className="splash-mark"/>
      <Image src="/brand/skor-wordmark.png" alt="SKOR — Score. Rise. Repeat." width={330} height={128} priority className="splash-wordmark"/>
      <p>Your game. Your people.<br/><b>Your sporting world.</b></p>
      <Button onClick={()=>setScreen("phone")}>ENTER THE ARENA <ArrowRight size={17}/></Button>
      <small><Zap size={12}/> SOUND ON · TAP TO ENTER</small>
    </motion.div>
    <div className="splash-footer"><span>PLAY WITH PURPOSE</span><span>CONNECT · COMPETE · CLIMB</span><span>SKOR 2.0</span></div>
  </main>;

  if(screen==="phone"||screen==="otp") return <main className="auth-screen">
    <div className="auth-visual"><div className="auth-visual-glow"/><Brand/><div className="auth-visual-title">YOUR SPORTS.<br/><em>YOUR PEOPLE.</em></div><p>One community. Every game.</p><div className="auth-visual-bottom"><span>01 — CONNECT</span><span>02 — COMPETE</span><span>03 — CLIMB</span></div></div>
    <section className="auth-form-panel"><button className="back-text" onClick={()=>setScreen("splash")}><ArrowLeft size={16}/> Back</button>
      <div className="auth-form-content"><div className="eyebrow">WELCOME TO THE ARENA</div>
      {screen==="phone"?<>
        <h1>Get in the <em>game.</em></h1><p className="muted">Enter your mobile number to join the SKOR community.</p>
        <form onSubmit={e=>{e.preventDefault();startPhoneFlow();}}><label>Mobile number</label><div className="phone-field"><span>🇮🇳 +91</span><input value={phone} onChange={e=>setPhone(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="Enter mobile number" inputMode="numeric" maxLength={10}/></div><Button type="submit" className="wide">CONTINUE <ArrowRight size={17}/></Button></form>
      </>:<>
        <h1>Verify <em>it&apos;s you.</em></h1><p className="muted">Enter the SKOR demo code for {demoPhone}. No SMS will be sent during testing.</p>
        <form onSubmit={e=>{e.preventDefault();verifyOtp();}}><label>6-digit OTP</label><input className="otp-field" value={otp} onChange={e=>setOtp(e.target.value.replace(/\D/g,"").slice(0,6))} placeholder="• • • • • •" inputMode="numeric" maxLength={6}/><div className="otp-help"><span>SKOR demo OTP: <b>123456</b></span><button type="button" onClick={()=>setScreen("phone")}>Change number</button></div><Button type="submit" className="wide">VERIFY & CONTINUE <ArrowRight size={17}/></Button></form>
      </>}
      {otpMessage&&<div className="inline-error">{otpMessage}</div>}
      <div className="secure-note"><ShieldCheck size={16}/> Your information is safe and secure with us.</div>
      <p className="legal-copy">By continuing, you agree to our <a>Terms of Service</a> and <a>Privacy Policy</a>.</p>
      </div></section>
  </main>;

  if(screen==="profile") return <main className="profile-setup">
    <div className="profile-setup-card"><Brand/><div className="eyebrow">01 / MAKE IT YOURS</div><h1>Create your <em>player profile.</em></h1><p className="muted">Choose how the SKOR community will know you. Your profile name is required.</p>
      <form onSubmit={saveNewProfile}><label>Profile name <b className="required">*</b></label><input value={profileName} onChange={e=>setProfileName(e.target.value)} placeholder="e.g. MaddyRocks" required maxLength={20}/><small className="field-hint">3–20 characters · letters, numbers and underscores</small>
      <label>Full name <span>OPTIONAL</span></label><input value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Your name"/>
      <label>City <span>OPTIONAL</span></label><input value={city} onChange={e=>setCity(e.target.value)} placeholder="Where do you play?"/>
      <label>Favourite sport</label><div className="favourite-grid">{sportCards.map(s=><button type="button" key={s.id} className={favouriteSport===s.id?"fav-sport selected":"fav-sport"} onClick={()=>setFavouriteSport(s.id)}><span>{s.emoji}</span><small>{s.name}</small></button>)}</div>
      <Button type="submit" className="wide">CREATE PROFILE <ArrowRight size={17}/></Button></form>
    </div>
  </main>;

  const navItems:{id:Page;label:string;icon:React.ReactNode}[]=[
    {id:"home",label:"Home",icon:<Home size={18}/>},{id:"sports",label:"Sports",icon:<Grid2X2 size={18}/>},
    {id:"matches",label:"Matches",icon:<CalendarDays size={18}/>},{id:"players",label:"Players",icon:<UserRound size={18}/>},{id:"teams",label:"Teams",icon:<Users size={18}/>},{id:"community",label:"Community",icon:<CircleUserRound size={18}/>},{id:"activity",label:"Activity",icon:<Bell size={18}/>},{id:"profile",label:"Profile",icon:<UserRound size={18}/>}
  ];

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen?"sidebar-open":""}`}>
      <div className="sidebar-brand"><Brand/></div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav>{navItems.map(n=><button key={n.id} className={page===n.id?"nav-item active":"nav-item"} onClick={()=>go(n.id)}>{n.icon}<span>{n.label}</span>{n.id==="activity"&&activity.length>0&&<i className="nav-dot"/>}</button>)}</nav>
      <div className="sidebar-label sport-label">YOUR SPORTS</div>
      <button className={page==="cricket"||page==="score"?"nav-item active":"nav-item"} onClick={()=>go("cricket")}><span className="nav-emoji">🏏</span><span>Cricket</span><span className="ready-pill">LIVE</span></button>
      <button className="nav-item disabled" onClick={()=>notify("More sports are coming soon.")}><span className="nav-emoji">⚽</span><span>Football</span><small>SOON</small></button>
      <button className="nav-item disabled" onClick={()=>notify("More sports are coming soon.")}><span className="nav-emoji">🏸</span><span>Badminton</span><small>SOON</small></button>
      <div className="sidebar-bottom"><div className="sidebar-user"><div className="user-avatar">{profile?.profileName?.slice(0,1).toUpperCase()}</div><div><b>{profile?.profileName}</b><small>{profile?.city||"SKOR player"}</small></div><button onClick={signOut} aria-label="Sign out"><LogOut size={16}/></button></div><div className="sidebar-version">SKOR 2.0 · YOUR SPORTS COMMUNITY</div></div>
    </aside>

    <div className="main-column">
      <header className="topbar"><button className="mobile-menu" onClick={()=>setSidebarOpen(!sidebarOpen)}><Menu size={21}/></button><div className="breadcrumb">SKOR <ChevronRight size={13}/><b>{page==="score"?"LIVE SCORING":page.toUpperCase()}</b></div><div className="topbar-actions"><div className="search-box"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search matches..."/></div><IconButton label="Notifications" onClick={()=>go("activity")}><Bell size={18}/></IconButton><button className="top-avatar" onClick={()=>go("profile")}>{profile?.profileName?.slice(0,1).toUpperCase()}</button></div></header>

      <main className="page-content">
        <AnimatePresence mode="wait">
          <motion.div key={page} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.22}}>
            {page==="home"&&<HomePage profile={profile!} matches={matches} onGo={go} onCreate={()=>setModal("create")} onOpenMatch={openMatch} onDelete={deleteMatchFromList}/>}
            {page==="sports"&&<SportsPage onSelect={()=>go("cricket")} onToast={notify}/>}
            {page==="cricket"&&<CricketPage matches={matches.filter(m=>m.sport==="cricket")} currentUserId={profile!.id} onCreate={()=>setModal("create")} onJoin={()=>setModal("join")} onScore={()=>go("score")} onOpenMatch={openMatch} onDelete={deleteMatchFromList}/>}
            {page==="matches"&&<MatchesPage matches={filteredMatches} currentUserId={profile!.id} onCreate={()=>setModal("create")} onJoin={joinMatch} onOpen={openMatch} onDelete={deleteMatchFromList}/>}
            {page==="activity"&&<ActivityPage activity={activity}/>}
            {page==="profile"&&<ProfilePage profile={profile!} onSave={async p=>{if(isSupabaseConfigured){const {error}=await getSupabase()!.from("user_profiles").update({profile_name:p.profileName,full_name:p.fullName||null,city:p.city||null,favourite_sport_id:p.favouriteSport}).eq("id",p.id);if(error){setToast(error.message);return;}}else saveProfile(p);setProfile(p);notify("Profile updated.");}} onSignOut={signOut}/>}
            {page==="score"&&<CricketWorkspace mode="score" match={currentMatch} userId={profile!.id} onBack={()=>go("matches")} onToast={notify} onNavigate={go} onMatchesChanged={()=>{void refreshCommunityData(profile!.id);}}/>}
            {page==="teams"&&<CricketWorkspace mode="teams" match={null} userId={profile!.id} onToast={notify} onNavigate={go}/>}
            {page==="players"&&<CricketWorkspace mode="players" match={null} userId={profile!.id} onToast={notify} onNavigate={go}/>}
            {page==="community"&&<CricketWorkspace mode="community" match={null} userId={profile!.id} onToast={notify} onNavigate={go}/>}
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="app-footer"><span>© 2026 SKOR · SCORE. RISE. REPEAT.</span><span>BUILT FOR THE LOVE OF SPORT <span className="lime">✦</span></span></footer>
    </div>

    <AnimatePresence>
      {modal&&<ModalShell title={modal==="create"?"Create a cricket match":"Find your next game"} onClose={()=>setModal(null)}>
        {modal==="create"?<form className="modal-form" onSubmit={createMatch}>
          <label>Match name<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. Sunday Smashers"/></label>
          <label>Venue<input required value={form.venue} onChange={e=>setForm({...form,venue:e.target.value})} placeholder="Ground or turf name"/></label>
          <div className="form-row"><label>Date<input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></label><label>Start time<input type="time" value={form.time} onChange={e=>setForm({...form,time:e.target.value})}/></label></div>
          <div className="form-row"><label>Format<select value={form.format} onChange={e=>setForm({...form,format:e.target.value,overs:Number(e.target.value.replace(/\D/g,""))||20})}><option>T10</option><option>T15</option><option>T20</option><option>40 Overs</option><option>50 Overs</option></select></label><label>Players<input type="number" min="4" max="30" value={form.maxPlayers} onChange={e=>setForm({...form,maxPlayers:Number(e.target.value)})}/></label></div>
          {cricketTeams.length < 2 ? (
            <div className="inline-error">
              Add players in Players and create at least 2 teams in Teams before creating a match.{" "}
              <button type="button" className="inline-link" onClick={() => { setModal(null); go("teams"); }}>GO TO TEAMS →</button>
            </div>
          ) : (
            <div className="form-row">
              <label>Team A <select required value={teamAId} onChange={e=>{setTeamAId(e.target.value);const t=cricketTeams.find(x=>x.id===e.target.value);if(t)setForm({...form,teamA:t.name});}}><option value="">Select Team A</option>{cricketTeams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <label>Team B <select required value={teamBId} onChange={e=>{setTeamBId(e.target.value);const t=cricketTeams.find(x=>x.id===e.target.value);if(t)setForm({...form,teamB:t.name});}}><option value="">Select Team B</option>{cricketTeams.filter(t=>t.id!==teamAId).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            </div>
          )}
          <Button type="submit" className="wide" disabled={cricketTeams.length < 2}>CREATE MATCH <ArrowRight size={16}/></Button>
        </form>:<div className="join-list">{upcoming.map(m=><div className="join-row" key={m.id}><div><b>{m.title}</b><small><MapPin size={12}/> {m.venue} · {m.date}</small><small>{m.players.length}/{m.maxPlayers} players · Hosted by {m.host}</small></div><Button onClick={()=>joinMatch(m)} variant="secondary">JOIN</Button></div>)}{upcoming.length===0&&<EmptyState title="No upcoming matches" copy="Create the first game and bring your team together."/>}</div>}
      </ModalShell>}
    </AnimatePresence>
    {toast&&<motion.div className="toast" initial={{opacity:0,y:15}} animate={{opacity:1,y:0}} exit={{opacity:0}}><Check size={16}/>{toast}</motion.div>}
    <div className={`mobile-bottom-nav ${sidebarOpen?"mobile-nav-hidden":""}`}>{navItems.map(n=><button key={n.id} className={page===n.id?"active":""} onClick={()=>go(n.id)}>{n.icon}<small>{n.label}</small></button>)}</div>
  </div>;
}

function PageTitle({eyebrow,title,copy,action}:{eyebrow:string;title:string;copy:string;action?:React.ReactNode}) {
  return <div className="page-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{copy}</p></div>{action}</div>;
}
function StatCard({icon,value,label,accent=false}:{icon:React.ReactNode;value:string;label:string;accent?:boolean}) {
  return <div className={`stat-card ${accent?"stat-accent":""}`}><span>{icon}</span><div><b>{value}</b><small>{label}</small></div></div>;
}
function MatchRow({match,isCreator,onOpen,onJoin,onDelete}:{match:Match;isCreator:boolean;onOpen:()=>void;onJoin?:()=>void;onDelete?:()=>void}) {
  return <div className="match-row"><div className="match-date"><b>{new Date(match.date+"T00:00:00").toLocaleDateString("en-IN",{day:"2-digit"})}</b><small>{new Date(match.date+"T00:00:00").toLocaleDateString("en-IN",{month:"short"}).toUpperCase()}</small></div><div className="match-info"><b>{match.title}</b><small><MapPin size={12}/> {match.venue} · {match.teamA} vs {match.teamB}</small><small><Clock3 size={12}/> {match.time} · {match.format} · {match.players.length}/{match.maxPlayers} players{isCreator ? " · Created by you" : ` · Host: ${match.host}`}</small></div><span className={`status status-${match.status}`}>{match.status}</span><div className="match-actions"><Button variant={isCreator ? "primary" : "ghost"} onClick={onOpen}>{isCreator && match.status !== "completed" ? "SCORE" : "VIEW SCORECARD"} <ChevronRight size={14}/></Button>{onJoin&&<Button variant="secondary" onClick={onJoin}>JOIN</Button>}{isCreator&&onDelete&&<button type="button" className="cw-delete-match" onClick={onDelete} aria-label="Delete match"><Trash2 size={13}/> DELETE</button>}</div></div>;
}
function HomePage({profile,matches,onGo,onCreate,onOpenMatch,onDelete}:{profile:UserProfile;matches:Match[];onGo:(p:Page)=>void;onCreate:()=>void;onOpenMatch:(m:Match)=>void;onDelete:(m:Match)=>void}) {
  const live=matches.filter(m=>m.status==="live");
  const next=matches.filter(m=>m.status==="upcoming").slice(0,2);
  return <div className="page-stack">
    <div className="welcome-line"><div><div className="eyebrow">YOUR SPORTS COMMUNITY</div><h1>Hey, {profile.profileName}<span className="lime"> ✦</span></h1><p>Good things happen when you get in the game.</p></div><div className="welcome-date"><CalendarDays size={15}/>{new Date().toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"})}</div></div>
    <section className="hero-card"><div className="hero-overlay"/><div className="hero-content"><div className="hero-kicker"><span/> THE GAME NEVER STOPS</div><h2>YOUR GAME.<br/><em>YOUR MOMENT.</em></h2><p>Discover sports, connect with players, create matches and make every moment count.</p><Button onClick={()=>onGo("sports")}>EXPLORE SPORTS <ArrowRight size={16}/></Button></div><div className="hero-athlete"><div className="athlete-orbit orbit-one"/><div className="athlete-orbit orbit-two"/><span>🏏</span></div><div className="hero-bottom-tag">PLAY · CONNECT · RISE</div></section>
    <div className="stats-grid"><StatCard icon={<Trophy/>} value="01" label="SPORT ACTIVE" accent/><StatCard icon={<CalendarDays/>} value={String(matches.length).padStart(2,"0")} label="MATCHES CREATED"/><StatCard icon={<Users/>} value={String(matches.reduce((a,m)=>a+m.players.length,0)).padStart(2,"0")} label="PLAYER SPOTS"/><StatCard icon={<Flame/>} value={String(live.length).padStart(2,"0")} label="LIVE RIGHT NOW"/></div>
    <section className="section-block"><div className="section-heading"><div><div className="eyebrow">PICK YOUR PLAYGROUND</div><h2>Explore sports<span className="lime">.</span></h2></div><button className="inline-link" onClick={()=>onGo("sports")}>VIEW ALL <ArrowRight size={15}/></button></div><div className="sports-grid">{sportCards.slice(0,4).map(s=><SportTile key={s.id} sport={s} onClick={()=>onGo(s.id==="cricket"?"cricket":"sports")}/>)}</div></section>
    <section className="section-block"><div className="section-heading"><div><div className="eyebrow">MAKE IT HAPPEN</div><h2>Get in the game<span className="lime">.</span></h2></div></div><div className="quick-actions"><button onClick={onCreate}><span className="quick-icon"><Plus/></span><b>Create a match</b><small>Set up your next game</small><ArrowRight className="quick-arrow"/></button><button onClick={()=>onGo("matches")}><span className="quick-icon"><Search/></span><b>Find a match</b><small>Join players near you</small><ArrowRight className="quick-arrow"/></button><button onClick={()=>onGo("cricket")}><span className="quick-icon"><ChartNoAxesCombined/></span><b>Cricket central</b><small>Scores, teams and stats</small><ArrowRight className="quick-arrow"/></button></div></section>
    <section className="section-block"><div className="section-heading"><div><div className="eyebrow">UP NEXT</div><h2>Upcoming matches<span className="lime">.</span></h2></div><button className="inline-link" onClick={()=>onGo("matches")}>ALL MATCHES <ArrowRight size={15}/></button></div>{next.length?next.map(m=><MatchRow key={m.id} match={m} isCreator={m.hostId===profile.id} onOpen={()=>onOpenMatch(m)} onDelete={()=>onDelete(m)}/>):<EmptyState title="Your next game starts here" copy="Create a match or join a game to get moving."/>}</section>
  </div>;
}
function SportTile({sport,onClick}:{sport:typeof sportCards[number];onClick:()=>void}) {
  return <motion.button whileHover={{y:-5}} whileTap={{scale:.98}} className={`sport-tile ${sport.className}`} onClick={onClick}><span className="tile-top"><small>{sport.tag}</small><ArrowDownRight size={17}/></span><span className="tile-emoji">{sport.emoji}</span><span className="tile-name">{sport.name}</span><span className="tile-sub">{sport.sub}</span></motion.button>;
}
function SportsPage({onSelect,onToast}:{onSelect:()=>void;onToast:(m:string)=>void}) {
  return <div className="page-stack"><PageTitle eyebrow="DISCOVER YOUR NEXT OBSESSION" title="Find your sport." copy="Every game has a place here. Pick your playground and bring your people."/><div className="sports-page-grid">{sportCards.map(s=><div key={s.id} className="sports-page-card"><SportTile sport={s} onClick={s.id==="cricket"?onSelect:()=>onToast(`${s.name} is on our roadmap. Cricket is live first!`)}/><p>{s.id==="cricket"?"Create games, find players, track scores and build your cricket community.":"We're getting this sport ready for the SKOR community."}</p></div>)}</div><div className="roadmap-banner"><Sparkles/><div><b>More sports. More ways to play.</b><p>We&apos;re building the next chapters of SKOR one sport at a time.</p></div></div></div>;
}
function CricketPage({matches,currentUserId,onCreate,onJoin,onScore,onOpenMatch,onDelete}:{matches:Match[];currentUserId:string;onCreate:()=>void;onJoin:()=>void;onScore:()=>void;onOpenMatch:(m:Match)=>void;onDelete:(m:Match)=>void}) {
  return <div className="page-stack"><div className="cricket-hero-panel"><div className="eyebrow">SKOR SPORTS / CRICKET</div><h1>THE GAME.<br/><em>YOUR RULES.</em></h1><p>From the first ball to the final over, make every match a moment worth remembering.</p><div className="hero-cta-row"><Button onClick={onCreate}><Plus size={16}/> CREATE MATCH</Button><Button variant="secondary" onClick={onJoin}>FIND A MATCH <Search size={15}/></Button></div><div className="cricket-hero-ball">🏏</div></div>
    <div className="section-heading"><div><div className="eyebrow">YOUR CRICKET HUB</div><h2>Cricket central<span className="lime">.</span></h2></div></div>
    <div className="cricket-feature-grid"><button onClick={onCreate}><Plus/><b>Create a match</b><small>Host a game and invite your squad.</small></button><button onClick={onJoin}><Users/><b>Join a match</b><small>Find a game and get on the team sheet.</small></button><button onClick={()=>onScore()}><ChartNoAxesCombined/><b>Live scoring</b><small>Keep the score moving ball by ball.</small></button><button onClick={()=>{if(matches[0])onOpenMatch(matches[0]);}}><Medal/><b>Match history</b><small>Look back at your recent games.</small></button></div>
    <section className="section-block"><div className="section-heading"><div><div className="eyebrow">ON THE CALENDAR</div><h2>Cricket matches<span className="lime">.</span></h2></div></div>{matches.length?matches.map(m=><MatchRow key={m.id} match={m} isCreator={m.hostId===currentUserId} onOpen={()=>onOpenMatch(m)} onDelete={()=>onDelete(m)}/>):<EmptyState title="No cricket matches yet" copy="Create the first match and get your squad together."/>}</section>
  </div>;
}
function MatchesPage({matches,currentUserId,onCreate,onJoin,onOpen,onDelete}:{matches:Match[];currentUserId:string;onCreate:()=>void;onJoin:(m:Match)=>void;onOpen:(m:Match)=>void;onDelete:(m:Match)=>void}) {
  const [filter,setFilter]=useState<"all"|"upcoming"|"live"|"completed">("all");
  const rows=matches.filter(m=>filter==="all"||m.status===filter);
  return <div className="page-stack"><PageTitle eyebrow="THE FIXTURES" title="Matches." copy="Find a game, bring your squad or follow the action." action={<Button onClick={onCreate}><Plus size={16}/> CREATE MATCH</Button>}/><div className="filter-tabs">{(["all","upcoming","live","completed"] as const).map(f=><button key={f} className={filter===f?"selected":""} onClick={()=>setFilter(f)}>{f==="all"?"All matches":f[0].toUpperCase()+f.slice(1)}</button>)}</div>{rows.length?rows.map(m=><MatchRow key={m.id} match={m} isCreator={m.hostId===currentUserId} onOpen={()=>onOpen(m)} onJoin={m.status==="upcoming"?()=>onJoin(m):undefined} onDelete={()=>onDelete(m)}/>):<EmptyState title="No matches in this view" copy="Try another filter or create a new game."/>}</div>;
}
function ActivityPage({activity}:{activity:{id:string;message:string;at:string}[]}) {
  return <div className="page-stack"><PageTitle eyebrow="YOUR LATEST UPDATES" title="Activity." copy="All the little moments that make up your SKOR journey."/><div className="activity-list">{activity.length?activity.map(a=><div key={a.id} className="activity-row"><span><Activity size={17}/></span><div><b>{a.message}</b><small>{new Date(a.at).toLocaleString("en-IN")}</small></div></div>):<EmptyState title="It's quiet for now" copy="Your match updates and community activity will show up here."/>}</div></div>;
}
function ProfilePage({profile,onSave,onSignOut}:{profile:UserProfile;onSave:(p:UserProfile)=>void;onSignOut:()=>void}) {
  const [name,setName]=useState(profile.profileName);const [full,setFull]=useState(profile.fullName);const [city,setCity]=useState(profile.city);const [sport,setSport]=useState(profile.favouriteSport);
  return <div className="page-stack"><PageTitle eyebrow="YOUR PLAYER CARD" title="Your profile." copy="This is your identity in the SKOR community."/><div className="profile-layout"><div className="player-card"><div className="player-card-top"><span>SKOR PLAYER</span><span>✦ MEMBER</span></div><div className="player-avatar-large">{name.slice(0,1).toUpperCase()}</div><h2>{name}</h2><p>{city||"Your city"} · {sport}</p><div className="player-card-footer"><Brand small/><span>EST. 2026</span></div></div><form className="profile-edit" onSubmit={e=>{e.preventDefault();onSave({...profile,profileName:name.trim().toLowerCase().replace(/\s+/g,""),fullName:full,city,favouriteSport:sport});}}><div className="section-heading"><div><div className="eyebrow">ACCOUNT SETTINGS</div><h2>Edit details</h2></div></div><label>Profile name<input value={name} onChange={e=>setName(e.target.value)} required minLength={3} maxLength={20}/></label><label>Full name<input value={full} onChange={e=>setFull(e.target.value)}/></label><label>City<input value={city} onChange={e=>setCity(e.target.value)}/></label><label>Favourite sport<select value={sport} onChange={e=>setSport(e.target.value as SportId)}>{sportCards.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><Button type="submit">SAVE PROFILE <Check size={15}/></Button><button type="button" className="signout-btn" onClick={onSignOut}><LogOut size={15}/> Sign out</button></form></div></div>;
}
function ModalShell({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}) {
  return <motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><motion.section className="modal-card" initial={{opacity:0,y:24,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:12}} transition={{duration:.2}}><div className="modal-heading"><div><div className="eyebrow">SKOR / CRICKET</div><h2>{title}</h2></div><IconButton label="Close dialog" onClick={onClose}><X size={19}/></IconButton></div>{children}</motion.section></motion.div>;
}
function EmptyState({title,copy}:{title:string;copy:string}) {
  return <div className="empty-state"><div><Sparkles size={22}/></div><b>{title}</b><p>{copy}</p></div>;
}