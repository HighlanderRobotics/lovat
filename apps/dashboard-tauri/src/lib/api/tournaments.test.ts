import {afterEach,expect,it,vi} from 'vitest';
import {lovatAPI,type ApiResponse} from './client.ts';
import {getTournaments} from './endpoints.ts';
afterEach(()=>vi.restoreAllMocks());
const response=(tournaments:unknown[],count:number):ApiResponse=>({ok:true,status:200,body:'',headers:new Headers(),json:<T>()=>({tournaments,count}) as T});
it('loads later 2026 pages and sorts the complete catalog before the picker filters it',async()=>{
 const old=Array.from({length:500},(_,i)=>({key:'2024old'+i,name:'Old event '+i,date:'2024-03-01',isParticipant:false}));
 const api=vi.spyOn(lovatAPI,'get').mockResolvedValueOnce(response(old,501)).mockResolvedValueOnce(response([{key:'2026casnf',name:'CA District San Francisco Event',date:'2026-03-21',isParticipant:true}],501));
 const result=await getTournaments();
 expect(result.tournaments).toHaveLength(501);expect(result.tournaments[0].key).toBe('2026casnf');
 expect(api).toHaveBeenNthCalledWith(1,'/v1/manager/tournaments',{take:500,skip:0,filter:''});
 expect(api).toHaveBeenNthCalledWith(2,'/v1/manager/tournaments',{take:500,skip:500,filter:''});
});
it('keeps explicitly paginated calls bounded to the requested page',async()=>{
 const api=vi.spyOn(lovatAPI,'get').mockResolvedValue(response([{key:'2026casnf',name:'San Francisco'}],501));
 expect((await getTournaments({take:20,skip:100})).tournaments).toHaveLength(1);expect(api).toHaveBeenCalledTimes(1);
});
it('rejects an incomplete catalog instead of caching only old tournaments',async()=>{
 vi.spyOn(lovatAPI,'get').mockResolvedValueOnce(response([{key:'2024old',name:'Old event'}],2)).mockResolvedValueOnce(response([],2));
 await expect(getTournaments()).rejects.toThrow('incomplete');
});
