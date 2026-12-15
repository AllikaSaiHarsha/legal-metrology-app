import React from "react";
import {act, fireEvent, render, screen, waitFor} from "@testing-library/react-native";
import RoundsApp from "../screens/RoundsApp";
import * as Network from "expo-network";
import {api, restore, refreshOfficer} from "../services/rounds-api";
import {drafts, flush} from "../services/rounds-outbox";

jest.mock("../services/rounds-api",()=>({restore:jest.fn(),api:jest.fn(),demoEnabled:false,refreshOfficer:jest.fn(),onSessionExpired:()=>()=>{}}));
jest.mock("../services/rounds-outbox",()=>({drafts:jest.fn(),flush:jest.fn()}));
jest.mock("../services/rounds-background",()=>({registerSync:async()=>{}}));
jest.mock("expo-network",()=>({
 getNetworkStateAsync:async()=>({isConnected:false,isInternetReachable:false}),
 addNetworkStateListener:jest.fn(()=>({remove:jest.fn()}))
}));
jest.mock("expo-font",()=>({useFonts:()=>[true,null]}));
jest.mock("@expo/vector-icons/Feather",()=>()=>null);
jest.mock("expo-crypto",()=>({randomUUID:()=>"draft-1"}));
jest.mock("expo-audio",()=>({}));
jest.mock("expo-updates",()=>({}));
jest.mock("expo-image-picker",()=>({}));
jest.mock("expo-image-manipulator",()=>({}));
jest.mock("expo-haptics",()=>({}));
jest.mock("expo-file-system",()=>({}));
jest.mock("@react-native-async-storage/async-storage",()=>({getItem:async()=>null}));
jest.mock("react-native-safe-area-context",()=>({SafeAreaView:require("react-native").View}));

jest.setTimeout(60000);
test("offline restart and reconnect refresh open History after receipt, even if an older empty request arrives last",async()=>{
 const officer={id:"officer",teamId:"test",role:"inspector"};
 restore.mockResolvedValue(officer);
 refreshOfficer.mockResolvedValue(officer);
 const saved={operationId:"one",createdAt:"2026-12-14T10:00:00Z",panels:[{id:"front"}],state:"saved"};
 let local=saved;
 drafts.mockImplementation(async()=>[local]);
 let commit,finishOldRead;
 const committed=new Promise(resolve=>{commit=resolve;});
 const oldRead=new Promise(resolve=>{finishOldRead=resolve;});
 flush.mockImplementation(async()=>{
  await committed;
  local={...saved,state:"received",serverId:"server-1"};
 });
 let reads=0;
 api.mockImplementation(async path=>{
  if(!path.startsWith("/inspections?"))throw new Error("Unexpected endpoint "+path);
  if(++reads===1)return oldRead;
  return {items:[{id:"server-1",product:{name:"Recovered package"},date:saved.createdAt,analysisState:"complete"}],total:1};
 });
 render(React.createElement(RoundsApp));
 const history=await screen.findByText("History",{}, {timeout:20000});
 fireEvent.press(history);
 await screen.findByText("Saved on device");
 expect(api).not.toHaveBeenCalled();
 expect(flush).not.toHaveBeenCalled();
 const onNetwork=Network.addNetworkStateListener.mock.calls[0][0];
 await act(async()=>onNetwork({isConnected:true,isInternetReachable:true}));
 await waitFor(()=>expect(reads).toBe(1));
 await act(async()=>{commit();});
 await screen.findByText("Recovered package");
 await act(async()=>{finishOldRead({items:[],total:0});});
 expect(screen.getByText("Recovered package")).toBeTruthy();
 expect(screen.queryByText("Saved on device")).toBeNull();
 expect(flush).toHaveBeenCalledTimes(1);
 expect(reads).toBe(2);
});
