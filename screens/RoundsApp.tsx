import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, AppState, BackHandler, Image, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from "@expo/vector-icons/Feather";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import * as Crypto from "expo-crypto";
import * as Network from "expo-network";
import * as Updates from "expo-updates";
import { createAudioPlayer } from "expo-audio";
import { File } from "expo-file-system";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import scanTick from "../assets/scan-tick.wav";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { BarlowSemiCondensed_600SemiBold } from "@expo-google-fonts/barlow-semi-condensed/600SemiBold";
import { accessHeaders, api, Dashboard, Declaration, demoEnabled, demoLogin, evidenceUrl, FieldRoute, login, logout, Officer, Outcome, RecordDetail, restore, Stop, Summary } from "../services/rounds-api";
import { cacheRoutes, capture, deletePhoto, discardDraft, Draft, drafts, flush, readPhoto, readRoutes, saveDraft } from "../services/rounds-outbox";
import { declarationLabels as marks, queueLabel } from "../services/rounds-labels";
import { registerSync } from "../services/rounds-background";

const c = { forest:"#103e31", action:"#125940", ink:"#123e30", amber:"#ffcf52", bg:"#f7f8f2",
 white:"#ffffff", border:"#dce3d9", muted:"#52695e", pale:"#dff1e6", red:"#a42e35", warning:"#804700" };

const sides=["Front","Back","Side","Nutrition","Top","Base","Detail"];
const tabs = [
 ["Dashboard","grid"],["Visits","map"],["Scan","camera"],["History","clock"],["Profile","user"]
] as const;
type Screen = typeof tabs[number][0] | "Settings";
type Preferences = {haptics:boolean;sounds:boolean;saveToGallery:boolean};
const defaults: Preferences = {haptics:true,sounds:false,saveToGallery:false};
const newDraft = (stop?: Stop): Draft => ({operationId:Crypto.randomUUID(),createdAt:new Date().toISOString(),
 state:"draft",panels:[],...(stop ? {stopId:stop.id,location:stop.name + ", " + stop.address} : {})});

function Button({ label, onPress, icon, accent, disabled }: {label:string;onPress:()=>void;icon?:React.ComponentProps<typeof Feather>["name"];accent?:boolean;disabled?:boolean}) {
 return <Pressable accessibilityRole="button" accessibilityState={{disabled:!!disabled}} disabled={disabled} onPress={onPress}
  style={[styles.button,accent&&styles.amber,disabled&&styles.disabled]}>
  {icon&&<Feather name={icon} size={18} color={c.ink}/>}<Text style={styles.buttonText}>{label}</Text></Pressable>;
}
function Label({children}: {children:React.ReactNode}) { return <Text style={styles.label}>{children}</Text>; }
function Heading({children}: {children:React.ReactNode}) { return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>; }
function Panel({children}: {children:React.ReactNode}) { return <View style={styles.panel}>{children}</View>; }
function Copy({children}: {children:React.ReactNode}) {return <Text style={styles.copy}>{children}</Text>;}
function Badge({text,color=c.action}: {text:string;color?:string}) { return <Text style={[styles.badge,{color}]}>{text}</Text>; }
function showError(err: unknown) {
 if (!(err instanceof Error)) return "Something went wrong. Try again.";
 if (/fetch failed|network request failed|failed to fetch|ConnectException/i.test(err.message))
  return "Cannot reach the server. Check your connection and try again.";
 return err.message;
}

function Scorecard({record,editable,onChange,onRetake}: {record:RecordDetail;editable:boolean;onChange:(id:string)=>Promise<void>;onRetake:(id:string)=>void}) {
 const [active,setActive]=useState(0);
 const [selected,setSelected]=useState<Declaration>();
 const [reading,setReading]=useState("");
 const [reason,setReason]=useState("");
 const [outcome,setOutcome]=useState<Outcome>("passed");
 const [layout,setLayout]=useState({width:0,height:280});
 const [error,setError]=useState("");
 const [saving,setSaving]=useState(false);
 const [zoom,setZoom]=useState(false);
 const [highlight,setHighlight]=useState(true);
 const panel=record.panels[active];
 const assessment=record.assessment;
 const bounds=panel?.result;
 const aspect=bounds?.width && bounds.height ? bounds.width/bounds.height : 1;
 const width=Math.min(layout.width, layout.height*aspect);
 const height=width/aspect;
 const shown=assessment?.fields.flatMap(f=>f.observations.filter(o=>o.panelId===panel?.id&&o.box))||[];
 const busy=["queued","running","waiting_upload"].includes(record.analysisState);
 async function mutate(path:string,body:object) {
  setError("");setSaving(true);
  try { await api("/inspections/"+record.id+"/"+path,"POST",body);await onChange(record.id);setSelected(undefined); }
  catch(err){setError(showError(err));} finally{setSaving(false);}
 }
 return <Panel><Heading>{record.product.name || "Package inspection"}</Heading><Copy>{record.product.manufacturer || "Manufacturer unavailable"}</Copy>
  <Badge text={busy?"Analysis pending":record.analysisState==="failed"?"Photo needs attention":record.status==="completed"?"Reviewed":"Inspection received"}/>
  {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
  {!record.panels.length&&!busy&&(record.legacyImage
   ? <Image accessibilityLabel="Historical package photo" source={{uri:evidenceUrl(record.legacyImage),headers:accessHeaders()}}
      onError={()=>setError("Historical package photo is unavailable.")} style={{height:280,width:"100%"}} resizeMode="contain"/>
   : <Copy>Package evidence is unavailable.</Copy>)}
  {panel?.url&&<View style={styles.viewer} onLayout={e=>setLayout(e.nativeEvent.layout)}>
   <View style={{width,height,transform:[{scale:zoom?1.6:1}]}}><Image accessibilityLabel={panel.label} source={{uri:evidenceUrl(panel.url),headers:accessHeaders()}} style={{width,height}} resizeMode="contain"/>
   {highlight&&shown.map(o=><View key={o.id} pointerEvents="none" style={{position:"absolute",borderWidth:2,borderColor:selected?.observations.some(obs=>obs.id===o.id)?c.amber:c.action,
     left:width*o.box!.x/1000,top:height*o.box!.y/1000,width:width*o.box!.width/1000,height:height*o.box!.height/1000}}/>)}</View></View>}
  <View style={styles.row}>{record.panels.map((p,i)=><Button key={p.id} accent={i===active} label={p.label} onPress={()=>{setActive(i);setZoom(false);}}/>)}</View>
  {panel?.url&&<View style={styles.row}><Button label={zoom?"Fit photo":"Zoom photo"} onPress={()=>setZoom(!zoom)}/><Button label={highlight?"Hide boxes":"Show boxes"} onPress={()=>setHighlight(!highlight)}/></View>}
  {editable&&panel&&!busy&&<Button label="Replace photo" icon="camera" onPress={()=>onRetake(panel.id)}/>}
  {editable&&panel?.state==="failed"&&<Button label="Retry photo" disabled={saving||busy} onPress={()=>mutate("retry",{panelIds:[panel.id]})}/>}
  {assessment&&<><Label>Rule 6 scorecard</Label><Copy>{assessment.score===null?"Score unavailable":assessment.score+"%"+(assessment.provisional?" · provisional":"")}</Copy>
   <View style={styles.row}>{Object.entries(assessment.counts).map(([key,count])=><Badge key={key} text={count+" "+marks[key as Outcome]} color={key==="failed"?c.red:key==="needs_review"?c.warning:c.action}/>)}</View>
   {assessment.fields.map(f=><Pressable accessibilityRole="button" accessibilityState={{selected:selected?.id===f.id}} key={f.id} style={[styles.line,selected?.id===f.id&&styles.selected]} onPress={()=>{
     setSelected(f);setReading(f.value||"");setReason("");setOutcome(f.outcome==="needs_review"?"passed":f.outcome);
     const index=record.panels.findIndex(p=>f.observations.some(o=>o.panelId===p.id&&o.box));if(index>=0)setActive(index);
   }}><View style={styles.grow}><Label>{f.label}</Label><Copy>{f.value||f.reason}</Copy></View><Badge text={marks[f.outcome]} color={f.outcome==="failed"?c.red:f.outcome==="needs_review"?c.warning:c.action}/></Pressable>)}
   {!editable&&selected&&<View style={styles.section}>
    <Label>Evidence for {selected.label}</Label>
    {selected.observations.map(obs=><Button key={obs.id} label={obs.text||"Package photo"} onPress={()=>{
     const index=record.panels.findIndex(p=>p.id===obs.panelId);if(index>=0)setActive(index);
    }}/>)}
    {!selected.observations.length&&<Copy>{selected.reason}</Copy>}
   </View>}
   {editable&&selected&&<View style={styles.section}><Label>Review {selected.label}</Label><View style={styles.row}>{(Object.keys(marks) as Outcome[]).map(value=><Button key={value} label={marks[value]} accent={outcome===value} onPress={()=>setOutcome(value)}/>)}</View>
    {selected.observations.map(obs=><Button key={obs.id} label={obs.text} onPress={()=>{setReading(obs.text);const index=record.panels.findIndex(p=>p.id===obs.panelId);if(index>=0)setActive(index);}}/>)}
    <TextInput style={styles.input} accessibilityLabel="Reviewed value" placeholder="Reviewed value" value={reading} onChangeText={setReading}/>
    <TextInput style={styles.input} accessibilityLabel="Review reason" placeholder="Reason" value={reason} onChangeText={setReason}/>
    <Button accent disabled={busy||saving||!reason.trim()} label="Save review" onPress={()=>mutate("reviews",{revision:record.revision,field:selected.id,outcome,reason,value:reading||undefined,
      observationId:selected.observations.find(o=>o.text===reading&&o.panelId===panel?.id)?.id})}/></View>}
   {editable&&<Button accent label="Save inspection" disabled={busy||saving} onPress={()=>mutate("reviews",{revision:record.revision,finalize:true})}/>}
  </>}
  <Button label="Open web report" icon="file-text" onPress={()=>{void Linking.openURL(evidenceUrl("/inspection/"+record.id)).catch(err=>setError(showError(err)));}}/>
 </Panel>;
}

export default function RoundsApp() {
 const [fonts,fontError]=useFonts({Inter_400Regular,Inter_600SemiBold,BarlowSemiCondensed_600SemiBold});
 const [user,setUser]=useState<Officer|null>(null);
 const [initial,setInitial]=useState(true);

 const [screen,setScreen]=useState<Screen>("Dashboard");
 const [email,setEmail]=useState("");
 const [pass,setPass]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [online,setOnline]=useState(false);
 const historyRequest=useRef(0);
 const dashboardRequest=useRef(0);
 const [preferences,setPreferences]=useState(defaults);
 const [data,setData]=useState<Dashboard>();
 const [history,setHistory]=useState<Summary[]>([]);
 const [page,setPage]=useState(1);
 const [total,setTotal]=useState(0);
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("");
 const [routes,setRoutes]=useState<FieldRoute[]>([]);
 const [selectedRoute,setSelectedRoute]=useState<string>();
 const [selectedStop,setSelectedStop]=useState<string>();
 const [queue,setQueue]=useState<Draft[]>([]);
 const [draft,setDraft]=useState<Draft>(()=>newDraft());
 const [record,setRecord]=useState<RecordDetail>();
 const [refreshing,setRefreshing]=useState(false);
 const [lastSync,setLastSync]=useState<string>();
 const [preview,setPreview]=useState<string>();
 const [previewId,setPreviewId]=useState<string>();
 const convertToPreview=(bytes:Uint8Array)=>"data:image/jpeg;base64,"+btoa(Array.from(bytes,n=>String.fromCharCode(n)).join(""));
 useEffect(()=>{
  if(!user||!previewId||draft.state==="received"){setPreview(undefined);return;}
  let live=true;
  void readPhoto(user,draft,previewId).then(bytes=>{if(live)setPreview(convertToPreview(bytes));}).catch(()=>{if(live)setPreview(undefined);});
  return()=>{live=false;};
 },[user,draft,previewId]);
 useEffect(()=>{
  if(Platform.OS==="web")return;
  const sub=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(record){setRecord(undefined);return true;}
   if(screen==="Settings"){setScreen("Profile");return true;}
   if(screen!=="Dashboard"){setScreen("Dashboard");return true;}
   return false;
  });
  return()=>sub.remove();
 },[screen,record]);
 const visibleRoute=routes.find(route=>route.id===selectedRoute)||routes[0];
 const activeStop=visibleRoute?.stops.find(stop=>stop.id===selectedStop);

 useEffect(()=>{void restore().then(setUser).catch(err=>setError(showError(err))).finally(()=>setInitial(false));},[]);
 const reloadQueue=useCallback(async()=>{if(user)setQueue(await drafts(user));},[user]);
 const sync=useCallback(async(manual=false)=>{
  if(!user) return;
  try {
   await reloadQueue();
   if(!online)return;
   await flush(user,manual);
   const saved=await drafts(user);
   setQueue(saved);
   if(!saved.some(item=>["uploading","blocked","saved"].includes(item.state)))
    setLastSync(new Date().toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}));
  } catch(err){setError(showError(err));}
 },[user,reloadQueue,online]);
 const loadDashboard=useCallback(async()=>{
  const request=++dashboardRequest.current;
  if(!user||!online)return;
  try{
   const result=await api<Dashboard>("/dashboard");
   if(request===dashboardRequest.current)setData(result);
  }catch(err){if(request===dashboardRequest.current)setError(showError(err));}
 },[user,online]);
 const loadHistory=useCallback(async()=>{
  const request=++historyRequest.current;
  if(!user||!online)return;
  try{
   const response=await api<{items:Summary[];total:number}>("/inspections?page="+page+"&q="+encodeURIComponent(query)+"&status="+filter);
   if(request!==historyRequest.current)return;
   setHistory(response.items);
   setTotal(response.total);
  }catch(err){if(request===historyRequest.current)setError(showError(err));}
 },[user,page,query,filter,online]);
 const loadRoutes=useCallback(async()=>{
  if(!user)return;
  try{
   if(!online){setRoutes(await readRoutes(user));return;}
   const result=await api<FieldRoute[]>("/routes");
   setRoutes(result);
   await cacheRoutes(user,result);
  }catch(err){try{setRoutes(await readRoutes(user));}catch{setError(showError(err));}}
 },[user,online]);
 const loadRecord=useCallback(async(id:string)=>{
  try{setRecord(await api<RecordDetail>("/inspections/"+id));}catch(err){setError(showError(err));}
 },[]);
 useEffect(()=>{
  if(!user)return;
  void AsyncStorage.getItem("rounds-preferences:"+user.teamId+":"+user.id).then(value=>setPreferences(value?JSON.parse(value):defaults)).catch(()=>undefined);
  void registerSync().catch(()=>undefined);
  let live=true, notified=false;
  const connection=Network.addNetworkStateListener(state=>{
   notified=true;
   if(live)setOnline(state.isConnected===true&&state.isInternetReachable!==false);
  });
  void Network.getNetworkStateAsync().then(state=>{
   if(live&&!notified)setOnline(state.isConnected!==false&&state.isInternetReachable!==false);
  }).catch(()=>{if(live&&!notified)setOnline(true);});
  return()=>{live=false;connection.remove();};
 },[user]);
 useEffect(()=>{
  if(!user)return;
  void sync();
  if(!online)return;
  const lifecycle=AppState.addEventListener("change",state=>{if(state==="active")void sync();});
  const timer=setInterval(()=>{if(AppState.currentState==="active")void sync();},12000);
  return()=>{lifecycle.remove();clearInterval(timer);};
 },[user,sync,online]);
 // A reconnect can fetch the empty registry before the upload is committed.
 // Refresh when a new receipt is observed, including uploads from a background task.
 const receivedCount=queue.filter(item=>item.state==="received").length;
 useEffect(()=>{
  if(screen==="Dashboard")void loadDashboard();
  if(screen==="Visits")void loadRoutes();
  if(screen==="History"&&!record)void loadHistory();
  return()=>{historyRequest.current++;dashboardRequest.current++;};
 },[screen,loadDashboard,loadRoutes,loadHistory,record,receivedCount]);
 useEffect(()=>{
  if(!online||screen!=="History"||record||!history.some(row=>["queued","running"].includes(row.analysisState)))return;
  const timer=setTimeout(()=>void loadHistory(),3500);
  return()=>clearTimeout(timer);
 },[online,screen,record,history,loadHistory]);
 const receivedDraft=queue.find(item=>item.operationId===draft.operationId&&item.serverId);
 useEffect(()=>{if(screen==="Scan"&&receivedDraft?.serverId&&!record)void loadRecord(receivedDraft.serverId);},[screen,receivedDraft?.serverId,record,loadRecord]);
 useEffect(()=>{
  if(!record||!online||!["queued","running"].includes(record.analysisState))return;
  const timer=setTimeout(()=>void loadRecord(record.id),1800);
  return()=>clearTimeout(timer);
 },[record,online,loadRecord]);

 function nav(next: Screen) {setScreen(next);setError("");setRecord(undefined);}
 function openScanner(stop?:Stop) {setDraft(newDraft(stop));setPreviewId(undefined);nav("Scan");}
 async function authenticate(demo=false) {
  setBusy(true);setError("");
  try{const person=demo?await demoLogin():await login(email,pass);setUser(person);setPass("");setScreen("Dashboard");}
  catch(err){setError(showError(err));}finally{setBusy(false);}
 }
 async function pick(camera:boolean, replaceId?:string, targetedDraft?:Draft) {
  if(!user||busy)return;
  setBusy(true);setError("");
  try {
   if(camera&&(await ImagePicker.requestCameraPermissionsAsync()).status!=="granted")throw new Error("Camera access is off. Allow it in Settings or use Gallery.");
   const result=camera?await ImagePicker.launchCameraAsync({mediaTypes:["images"],quality:1}):
    await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"],allowsMultipleSelection:!replaceId,selectionLimit:24,quality:1});
   if(result.canceled)return;
   if(preferences.haptics)void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
   if(preferences.sounds&&Platform.OS!=="web"){
    const player=createAudioPlayer(scanTick);
    player.play();
    setTimeout(()=>player.remove(),400);
   }
   let copyToGallery: ((uri: string) => Promise<void>) | undefined;
   if (preferences.saveToGallery && Platform.OS !== "web") {
    try {
     const gallery = await import("expo-media-library");
     if ((await gallery.requestPermissionsAsync(true)).granted) {
      copyToGallery = async uri => { await gallery.Asset.create(uri); };
     } else {
      setError("Gallery permission is off. The encrypted inspection can still be saved.");
     }
    } catch {
     setError("Saving a gallery copy is unavailable. The encrypted inspection can still be saved.");
    }
   }
   const source=targetedDraft??draft;
   let current={...source,panels:[...source.panels]};
   for(const item of result.assets.slice(0,source.replacement?1:24-current.panels.length+(replaceId?1:0))){
    const prepared=await manipulateAsync(item.uri, item.width>2800?[{resize:{width:2800}}]:[], {format:SaveFormat.JPEG,compress:.88});
    const old=replaceId?current.panels.find(p=>p.id===replaceId):undefined;
    const next=await capture(user,current,prepared.uri,"image/jpeg",old?.label||sides[current.panels.length]||"Detail");
    if(old){const replacement=next.panels.at(-1)!;next.panels=current.panels.map(p=>p.id===old.id?replacement:p);await saveDraft(user,next);await deletePhoto(user,current,old.id);}
    current=next;
    if(copyToGallery)await copyToGallery(prepared.uri).catch(()=>setError("The photo was saved to the inspection. The gallery copy could not be created."));
    if(Platform.OS!=="web" && prepared.uri!==item.uri){const temp=new File(prepared.uri);if(temp.exists)temp.delete();}
    setPreviewId((old?next.panels.find(p=>p.label===old.label):next.panels.at(-1))?.id);
   }
   setDraft(current);await reloadQueue();
  }catch(err){setError(showError(err));}finally{setBusy(false);}
 }
 async function send() {
  if(!user||!draft.panels.length)return;
  setBusy(true);setError("");
  try{const next:Draft={...draft,state:"saved"};await saveDraft(user,next);setDraft(next);await reloadQueue();if(online)await sync(true);}
  catch(err){setError(showError(err));}finally{setBusy(false);}
 }
 async function removePhoto(id:string){
  if(!user)return;
  const next={...draft,panels:draft.panels.filter(p=>p.id!==id)};
  try{await saveDraft(user,next);setDraft(next);if(previewId===id)setPreviewId(next.panels[0]?.id);await deletePhoto(user,draft,id);await reloadQueue();}
  catch(err){setError(showError(err));}
 }
 async function settings(next:Preferences) {
  if(!user)return;
  setPreferences(next);
  await AsyncStorage.setItem("rounds-preferences:"+user.teamId+":"+user.id,JSON.stringify(next));
  if(online)await api("/me/preferences","PATCH",next).catch(err=>setError(showError(err)));
 }
 async function updateApp(){
  try{const result=await Updates.checkForUpdateAsync();if(result.isAvailable){await Updates.fetchUpdateAsync();Alert.alert("Update ready","Restart LegalMetrics to apply the update.",[{text:"Later"},{text:"Restart",onPress:()=>{void Updates.reloadAsync();}}]);}else Alert.alert("LegalMetrics is up to date");}
  catch(err){setError(showError(err));}
 }
 async function refresh(){
  setRefreshing(true);setError("");
  await sync(true);
  await (screen==="Visits"?loadRoutes():screen==="History"?loadHistory():loadDashboard());
  setRefreshing(false);
 }
 async function complete(stop:Stop){
  if(!user||!stop.visit)return;
  if(queue.some(item=>item.stopId===stop.id&&item.panels.length&&item.state!=="received")){setError("Sync every scan for this stop before completing the visit.");return;}
  try{await api("/visits/"+stop.visit.id+"/commit","POST",{});await loadRoutes();}
  catch(err){setError(showError(err));}
 }
 function retake(inspectionId:string,panelId:string){
  const next={...newDraft(),replacement:{inspectionId,panelId}};
  setDraft(next);nav("Scan");void pick(true,undefined,next);
 }
 const working=queue.find(item=>item.operationId===draft.operationId)||draft;
 const draftsWaiting=queue.filter(item=>item.panels.length&&item.state!=="received");
 if(initial||(!fonts&&!fontError))return <SafeAreaView style={styles.center}><ActivityIndicator color={c.action}/></SafeAreaView>;
 if(!user)return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
  <View style={styles.hero}><Feather name="camera" size={26} color={c.amber}/><Text style={styles.brand}>LegalMetrics</Text><Text style={styles.onGreen}>Field inspector sign-in</Text></View>
  <Panel><Heading>Sign in</Heading><Label>Officer email</Label><TextInput style={styles.input} accessibilityLabel="Officer email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail}/>
  <Label>Password</Label><TextInput style={styles.input} accessibilityLabel="Password" secureTextEntry value={pass} onChangeText={setPass}/>
  {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}<Button label={busy?"Signing in…":"Sign in"} accent disabled={busy||!email||!pass} onPress={()=>authenticate()}/>
  {demoEnabled&&<Button label="Open sample workspace" onPress={()=>authenticate(true)}/>}</Panel></ScrollView></SafeAreaView>;

 return <SafeAreaView style={styles.safe}><View style={styles.header}><Text style={styles.brand}>LegalMetrics</Text><Text accessibilityLiveRegion="polite" style={styles.onGreen}>{online?"Connected":"Offline"}</Text></View>
 <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh}/>}>
  {demoEnabled&&<Badge text="Demonstration workspace"/>}
  {error?<Text accessibilityRole="alert" style={styles.error}>{error}</Text>:null}
  {screen==="Dashboard"&&<><View style={styles.hero}><Text style={styles.onGreen}>Inspector workspace</Text><Text style={styles.brand}>{user.name||user.email}</Text>
   <View style={styles.row}><Button label="Scan a package" icon="camera" accent onPress={()=>openScanner()}/><Button label="Gallery" icon="image" onPress={()=>{const next=newDraft();setDraft(next);nav("Scan");void pick(false,undefined,next);}}/></View></View>
   <Panel><Heading>Inspection overview</Heading><View style={styles.row}>{[["Inspections",data?.total],["Reviewed compliance",data?.complianceRate==null?null:data.complianceRate+"%"],["Open violations",data?.openFlags],["Pending review",data?.pending]].map(([label,value])=><View style={styles.stat} key={label}><Heading>{value??"—"}</Heading><Copy>{label}</Copy></View>)}</View></Panel>
   <Panel><Heading>Synchronization</Heading><Copy>{draftsWaiting.length} on this device{lastSync?" · "+lastSync:""}</Copy><Button label="Sync now" icon="refresh-cw" onPress={()=>sync(true)}/></Panel>
   <Panel><Heading>Recent inspections</Heading>{data?.recent.length?data.recent.map(item=><Button label={item.product||"Package inspection"} key={item.id} onPress={()=>{nav("History");void loadRecord(item.id);}}/>):<Copy>No inspections to show.</Copy>}</Panel></>}
  {screen==="Scan"&&(record?<><Scorecard record={record} editable={user.role==="admin"||record.ownerId===user.id} onChange={loadRecord} onRetake={panelId=>retake(record.id,panelId)}/><Button label="New scan" onPress={()=>openScanner()}/></>:
   <><View style={styles.hero}><Heading><Text style={styles.onGreen}>Scan a package</Text></Heading><Text style={styles.onGreen}>{draft.replacement?"Replacement evidence":draft.location||"Standalone inspection"}</Text></View>
    <Panel>{preview?<View style={styles.viewer}><Image accessibilityLabel="Captured panel" source={{uri:preview}} style={{width:"100%",height:"100%"}} resizeMode="contain"/></View>:<View style={styles.reticle}><Feather name="maximize" size={58} color={c.amber}/><Text style={styles.onGreen}>Fit the whole label in the frame</Text></View>}
    <View style={styles.row}><Button label="Camera" icon="camera" accent disabled={busy||draft.state!=="draft"} onPress={()=>pick(true)}/><Button label="Gallery" icon="image" disabled={busy||draft.state!=="draft"} onPress={()=>pick(false)}/></View>
    <Label>{draft.panels.length} package photos</Label>
    {draft.panels.map((p,i)=><View style={styles.line} key={p.id}><Pressable style={styles.grow} accessibilityRole="button" onPress={()=>setPreviewId(p.id)}><Label>{p.label}</Label><Copy>{Math.ceil(p.byteLength/1024)} kB</Copy></Pressable>{draft.state==="draft"&&<View style={styles.row}>
     <Button label="Retake" disabled={busy} onPress={()=>pick(true,p.id)}/><Button label="Remove" disabled={busy} onPress={()=>removePhoto(p.id)}/>
     {i>0&&<Button label="Move up" onPress={()=>{const panels=[...draft.panels];[panels[i-1],panels[i]]=[panels[i],panels[i-1]];const next={...draft,panels};setDraft(next);void saveDraft(user,next).catch(err=>setError(showError(err)));}}/>}</View>}</View>)}
    {draft.state==="draft"?<><View style={styles.row}>{[["Unknown",undefined],["Domestic","not_applicable"],["Imported","applicable"]].map(([name,value])=><Button key={name} label={name!} accent={draft.origin===value} onPress={()=>setDraft({...draft,origin:value as Draft["origin"]})}/>)}</View>
     <Button label={busy?"Working…":online?"Analyze and sync":"Save on device"} accent disabled={busy||!draft.panels.length} onPress={send}/></>:<><Badge text={queueLabel(working.state)}/><Copy>{working.error?showError(new Error(working.error)):"Your photos will be analyzed after the server receives them."}</Copy><Button label="Sync now" onPress={()=>sync(true)}/><Button label="New scan" onPress={()=>openScanner()}/></>}
   </Panel></>)}
  {screen==="Visits"&&<><Heading>Assigned visits</Heading><Copy>{online?"Select a route to see its stops.":"Showing the last downloaded route."}</Copy>
   <View style={styles.row}>{routes.map(route=><Button key={route.id} label={route.name+" · "+route.date} accent={route.id===visibleRoute?.id} onPress={()=>{setSelectedRoute(route.id);setSelectedStop(undefined);}}/>)}</View>
   {!visibleRoute&&<Panel><Copy>No assigned routes. You can still scan a package.</Copy><Button label="New scan" accent onPress={()=>openScanner()}/></Panel>}
   {visibleRoute?.stops.map(stop=><Pressable key={stop.id} accessibilityRole="button" style={[styles.line,activeStop?.id===stop.id&&styles.selected]} onPress={()=>setSelectedStop(stop.id)}>
     <Badge text={String(stop.ordinal+1)}/><View style={styles.grow}><Label>{stop.name}</Label><Copy>{stop.address} · {stop.expected} expected</Copy></View><Badge text={stop.visit?.completedAt?"Complete":stop.visit?"In progress":"Assigned"}/></Pressable>)}
   {activeStop&&<Panel><Heading>{activeStop.name}</Heading><Copy>{activeStop.address}</Copy>
    {activeStop.latitude!==null&&activeStop.longitude!==null&&<Button label="Directions" icon="navigation" onPress={()=>{void Linking.openURL("https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(activeStop.latitude+","+activeStop.longitude));}}/>}
    {!activeStop.visit?.completedAt&&<Button accent label="Scan at this stop" icon="camera" onPress={()=>openScanner(activeStop)}/>}
    {activeStop.visit?.inspections.map(item=><Button key={item.id} label={(item.product.name||"Inspection")+" · "+item.analysisState} onPress={()=>{nav("History");void loadRecord(item.id);}}/>)}
    {activeStop.visit&&!activeStop.visit.completedAt&&<Button label="Complete visit" disabled={!online} onPress={()=>complete(activeStop)}/>}</Panel>}</>}
  {screen==="History"&&(record?<><Button label="Back to history" icon="arrow-left" onPress={()=>setRecord(undefined)}/><Scorecard record={record} editable={user.role==="admin"||record.ownerId===user.id} onChange={loadRecord} onRetake={panelId=>retake(record.id,panelId)}/></>:
   <><Heading>Past scans</Heading><TextInput style={styles.input} accessibilityLabel="Search scans" placeholder="Search inspections" value={query} onChangeText={value=>{setQuery(value);setPage(1);}}/>
   <View style={styles.row}>{[["All",""],["Reviewed","completed"],["In progress","in-progress"]].map(([label,value])=><Button key={label} label={label} accent={filter===value} onPress={()=>{setFilter(value);setPage(1);}}/>)}</View>
   {draftsWaiting.length>0&&<Panel><Label>On this device</Label>{draftsWaiting.map(item=><View key={item.operationId} style={styles.line}><View style={styles.grow}><Label>{queueLabel(item.state)}</Label><Copy>{item.location||item.createdAt.slice(0,10)} · {item.panels.length} photos</Copy></View>
    <Button label="Open" onPress={()=>{setDraft(item);nav("Scan");}}/>{item.state==="draft"&&<Button label="Discard" onPress={()=>Alert.alert("Discard this draft?","The photos on this device will be removed.",[{text:"Cancel"},{text:"Discard",style:"destructive",onPress:()=>void discardDraft(user,item).then(reloadQueue)}])}/>}</View>)}</Panel>}
   {history.length?history.map(item=><Pressable accessibilityRole="button" key={item.id} style={styles.line} onPress={()=>loadRecord(item.id)}><View style={styles.grow}><Label>{item.product.name||"Package inspection"}</Label><Copy>{item.date.slice(0,10)}</Copy></View><Badge text={item.status==="completed"?"Reviewed":item.analysisState}/></Pressable>):<Copy>No matching inspections.</Copy>}
   <View style={styles.row}><Button label="Previous" disabled={page===1} onPress={()=>setPage(page-1)}/><Copy>Page {page}</Copy><Button label="Next" disabled={page*20>=total} onPress={()=>setPage(page+1)}/></View></>)}
  {screen==="Profile"&&<Panel><Heading>{user.name||"Inspector"}</Heading><Copy>{user.email}</Copy><Badge text={user.role==="admin"?"Administrator":"Inspector"}/>
   <Button label="Settings" icon="settings" onPress={()=>nav("Settings")}/><Button label="Sign out" icon="log-out" onPress={()=>{void logout().then(()=>{setUser(null);setOnline(false);setLastSync(undefined);setData(undefined);setHistory([]);setRoutes([]);setQueue([]);setDraft(newDraft());nav("Dashboard");});}}/></Panel>}
  {screen==="Settings"&&<Panel><Heading>Settings</Heading>{([["haptics","Haptic feedback"],["sounds","Scan sounds"],["saveToGallery","Save scans to gallery"]] as const).map(([key,label])=>
   <View style={styles.line} key={key}><Label>{label}</Label><Switch accessibilityLabel={label} value={preferences[key]} onValueChange={value=>void settings({...preferences,[key]:value}).catch(err=>setError(showError(err)))}/></View>)}
   <Copy>{draftsWaiting.reduce((n,d)=>n+d.panels.reduce((m,p)=>m+p.byteLength,0),0)/1024|0} kB queued on this device</Copy><Button label="Sync now" onPress={()=>sync(true)}/>
   {Platform.OS!=="web"&&<Button label="Check for updates" onPress={updateApp}/>}<Button label="Back to profile" onPress={()=>nav("Profile")}/></Panel>}
 </ScrollView>
 <View style={styles.tabs}>{tabs.map(([target,icon])=><Pressable key={target} accessibilityRole="tab" accessibilityLabel={target} accessibilityState={{selected:screen===target}} style={[styles.tab,target==="Scan"&&styles.scanTab]} onPress={()=>target==="Scan"?nav("Scan"):nav(target)}>
 <Feather name={icon} size={target==="Scan"?22:19} color={c.ink}/><Text style={styles.tabLabel}>{target}</Text></Pressable>)}</View>
 </SafeAreaView>;
}

const styles=StyleSheet.create({
 safe:{flex:1,backgroundColor:c.bg},center:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:c.bg},
 header:{backgroundColor:c.forest,paddingHorizontal:18,paddingVertical:11,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},
 body:{padding:16,gap:13},brand:{fontSize:29,fontFamily:"BarlowSemiCondensed_600SemiBold",color:c.white},
 onGreen:{color:"#eff8ef",fontFamily:"Inter_400Regular"},hero:{padding:18,borderRadius:16,backgroundColor:c.forest,gap:8},
 panel:{backgroundColor:c.white,borderRadius:14,borderWidth:1,borderColor:c.border,padding:14,gap:10},
 heading:{color:c.ink,fontSize:26,fontFamily:"BarlowSemiCondensed_600SemiBold"},
 copy:{color:c.muted,fontSize:13,lineHeight:19,fontFamily:"Inter_400Regular"},label:{color:c.ink,fontSize:14,fontFamily:"Inter_600SemiBold"},
 grow:{flex:1,minWidth:0},row:{flexDirection:"row",flexWrap:"wrap",gap:6,alignItems:"center"},line:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingVertical:9,paddingHorizontal:6,gap:6,minHeight:51,borderBottomWidth:1,borderColor:c.border},selected:{backgroundColor:"#fff3cb"},
 section:{gap:8,paddingVertical:8},badge:{fontSize:12,fontFamily:"Inter_600SemiBold",paddingVertical:5,paddingHorizontal:7,borderRadius:7,backgroundColor:c.pale},
 button:{minHeight:44,paddingHorizontal:10,paddingVertical:7,borderRadius:10,borderWidth:1,borderColor:c.border,backgroundColor:c.white,alignItems:"center",justifyContent:"center",flexDirection:"row",gap:6},
 buttonText:{color:c.ink,fontFamily:"Inter_600SemiBold",fontSize:13,textAlign:"center"},amber:{backgroundColor:c.amber,borderColor:c.amber},disabled:{opacity:.55},
 input:{borderWidth:1,borderColor:c.border,borderRadius:8,padding:10,minHeight:44,color:c.ink,backgroundColor:c.white,fontFamily:"Inter_400Regular"},
 error:{color:c.red,padding:10,backgroundColor:"#ffece8",borderRadius:8,fontFamily:"Inter_600SemiBold"},
 stat:{flexBasis:"46%",padding:8},tabs:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingHorizontal:5,paddingVertical:5,borderTopWidth:1,borderColor:c.border,backgroundColor:c.white},
 tab:{flex:1,alignItems:"center",justifyContent:"center",minHeight:49,gap:2},scanTab:{backgroundColor:c.amber,borderRadius:12},
 tabLabel:{fontSize:10,color:c.ink,fontFamily:"Inter_600SemiBold"},reticle:{height:170,backgroundColor:c.forest,borderWidth:2,borderColor:c.action,borderRadius:13,justifyContent:"center",alignItems:"center",gap:12},
 viewer:{height:280,backgroundColor:c.pale,borderRadius:12,alignItems:"center",justifyContent:"center",overflow:"hidden"},
});
