import {num} from './takeoff-model.js';
export const floorTypes={design:'حسب التصميم',hdf:'HDF',ceramic:'سيراميك 60 × 60',porcelain:'بورسلين'};
export const floorBrands={hdf:['Kronotex','EGGER','AGT','Krono Original'],ceramic:['سيراميكا كليوباترا','الجوهرة','رويال','ليسيكو'],porcelain:['سيراميكا كليوباترا','الجوهرة','رويال','لابوتيه']};
export const materialsFields=[
 ['waterBrand','تأسيس تغذية المياه',['باننجر','Aquatherm','الشريف','برفكس']],
 ['drainBrand','تأسيس الصرف',['الشريف','مصر الحجاز','برفكس']],
 ['wireBrand','أسلاك وكابلات',['السويدي','جيزة للكابلات']],
 ['conduitBrand','مواسير وخراطيم الكهرباء',['السويدي','الشريف']],
 ['boxBrand','علب الكهرباء',[]],['paintBrand','الدهانات',['Jotun','Sipes','GLC','SCIB']],
 ['gypsumBrand','الجبس بورد',['Knauf','Gyproc']],['waterproofBrand','العزل',['Sika','CMB']],
 ['adhesiveBrand','لاصق وروبة',['Sika','CMB','Weber']],['sanitaryBrand','الأدوات الصحية',['Ideal Standard','Duravit','Roca','Cleopatra']],
 ['panelBrand','البانوهات والتجاليد',[]]
];
export const defaultMaterials={floorType:'design',floorBrand:'',wetFloorType:'design',wetFloorBrand:'',bathWallType:'ceramic',bathWallBrand:'',kitchenWallType:'ceramic',kitchenWallBrand:'',waterSystem:'PPR',drainSystem:'PVC',wireSystem:'نحاس',conduitSystem:'مواسير / خراطيم'};
export const roomKind=name=>/حمام|bath|toilet|wc/i.test(name||'')?'bath':/مطبخ|kitchen/i.test(name||'')?'kitchen':'dry';
export function materialForRoom(draft,r){
 const m={...defaultMaterials,...draft.materials},wet=roomKind(r.name)!=='dry',cfg=draft.estimateRooms?.[r.id]||{},kind=roomKind(r.name);
 const globalType=wet?m.wetFloorType:m.floorType,globalBrand=wet?m.wetFloorBrand:m.floorBrand;
 const wallType=cfg.wallTileType|| (kind==='bath'?m.bathWallType:kind==='kitchen'?m.kitchenWallType:'none');
 const wallBrand=cfg.wallTileBrand??(kind==='bath'?m.bathWallBrand:m.kitchenWallBrand);
 return {floorType:cfg.floorType||globalType,floorBrand:cfg.floorBrand??(cfg.floorType&&cfg.floorType!==globalType?'':globalBrand),wallType,wallBrand,wet};
}
export function wallPlasterAllowed(draft,r){const s=materialForRoom(draft,r);return !s.wet||s.wallType==='porcelain';}
export function materialSpec(draft,r,key,code){
 const m=draft.materials||{},s=materialForRoom(draft,r);
 const floorKeys=['ceramic','porcelain','woodFloor','hdf','hdfUnderlay','hdfTrim'];
 if(floorKeys.includes(key)&&code.startsWith('floor'))return {type:s.floorType==='design'?({ceramic:'سيراميك 60 × 60',porcelain:'بورسلين',hdf:'HDF',hdfUnderlay:'HDF',hdfTrim:'HDF',woodFloor:'خشب'}[key]||''):floorTypes[s.floorType]||'',brand:s.floorBrand};
 if(['wallCeramic','wallPorcelain'].includes(key))return {type:s.wallType==='porcelain'?'بورسلين حوائط':'سيراميك حوائط',brand:s.wallBrand};
 const map={waterPipe:[m.waterBrand,m.waterSystem],waterFitting:[m.waterBrand,m.waterSystem],drainPipe:[m.drainBrand,m.drainSystem],drainFitting:[m.drainBrand,m.drainSystem],cable:[m.wireBrand,m.wireSystem],conduit:[m.conduitBrand,m.conduitSystem],boxes:[m.boxBrand],paint:[m.paintBrand],primer:[m.paintBrand],putty:[m.paintBrand],gypsum:[m.gypsumBrand],gypsumWet:[m.gypsumBrand],waterproof:[m.waterproofBrand],adhesive:[m.adhesiveBrand],porcelainAdhesive:[m.adhesiveBrand],grout:[m.adhesiveBrand],sanitary:[m.sanitaryBrand],clad:[m.panelBrand],panel:[m.panelBrand],switchFinish:[draft.electrical?.brand,[draft.electrical?.series,draft.electrical?.color].filter(Boolean).join(' / ')]};
 const [brand,type]=map[key]||[];return {brand:brand||'',type:type||''};
}
export function specPriceKey(key,spec){return [key,spec.brand||'',spec.type||''].join('|');}
export function materialRate(draft,key,spec,reference){
 const k=specPriceKey(key,spec),rates=draft.materialRates||{};
 if(Object.hasOwn(rates,k))return {rate:num(rates[k]),source:'سعر المورد المدخل للمواصفة المختارة'};
 if(Object.hasOwn(draft.estimateRates||{},key))return {rate:num(draft.estimateRates[key]),source:'سعر عام مدخل من المكتب؛ راجع المواصفة'};
 if((key==='waterPipe'&&spec.type&&spec.type!=='PPR')||(key==='drainPipe'&&spec.type&&spec.type!=='PVC'))return {rate:null,source:'سعر المواصفة المختارة مطلوب'};
 // Generic price book values remain estimates, never advertised as supplier prices.
 return {rate:reference?.rate??null,source:reference?.source||'سعر المورد مطلوب',generic:!!(spec.brand||spec.type)};
}
