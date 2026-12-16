import { api, account } from "../services/rounds-api";
import { capture, drafts, flush, saveDraft } from "../services/rounds-outbox";

jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("expo-sqlite", () => ({}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("expo-file-system", () => ({}));
jest.mock("expo-crypto", () => ({
 randomUUID: () => "test-photo",
 CryptoDigestAlgorithm: { SHA256: "SHA-256" },
 digest: async () => new Uint8Array(32).buffer,
}));
jest.mock("../services/rounds-api", () => ({
 api:jest.fn(), account:jest.fn(),
 ApiError:class ApiError extends Error { constructor(status,message){super(message);this.status=status;} }
}));

test("retry after a lost receipt skips an already received photo", async () => {
 const officer={id:"field-1",teamId:"team-1",role:"inspector"};
 account.mockReturnValue(officer);
 const originalFetch=global.fetch;
 global.fetch=jest.fn(async uri => uri==="fixture-image"
  ? {arrayBuffer:async()=>new Uint8Array([1,2,3]).buffer}
  : {ok:true,status:200});
 try {
  const start={operationId:"lost-receipt",createdAt:"2026-12-13T10:00:00.000Z",panels:[],state:"draft"};
  const draft=await capture(officer,start,"fixture-image","image/jpeg","Front");
  await saveDraft(officer,{...draft,state:"saved"});
  api.mockImplementation(async path=>{
   if(path==="/inspections")return {id:"inspection-1",receipt:null};
   if(path.endsWith("/panels"))return {uploads:[{id:"test-photo",url:"fixture-storage",uploaded:false,headers:{}}]};
   throw new Error("Connection dropped after commit");
  });
  await flush(officer,true);
  expect((await drafts(officer))[0].state).toBe("saved");
  api.mockImplementation(async path=>{
   expect(path).toBe("/inspections");
   return {id:"inspection-1",receipt:{id:"existing-receipt"}};
  });
  await flush(officer,true);
  expect(await drafts(officer)).toEqual([expect.objectContaining({state:"received",serverId:"inspection-1"})]);
  expect(global.fetch.mock.calls.filter(([url])=>url==="fixture-storage")).toHaveLength(1);
  expect(await drafts({...officer,id:"field-2"})).toEqual([]);
 } finally { global.fetch=originalFetch; }
});

test("an identical officer ID in a different workspace cannot see or send a draft", async()=>{
 const first={id:"scope",teamId:"team",role:"inspector",workspace:"https://one.blue.example.org"};
 const other={...first,workspace:"https://two.blue.example.org"};
 const draft={state:"saved",operationId:"private-1",createdAt:"2026-12-15T00:00:00Z",panels:[]};
 await saveDraft(first,draft);
 expect(await drafts(first)).toEqual([draft]);
 expect(await drafts(other)).toEqual([]);
 account.mockReturnValue(other);
 api.mockClear();
 await flush(first,true);
 expect(api).not.toHaveBeenCalled();
});
