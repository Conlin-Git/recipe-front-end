// 判定版本 1，离线与联机使用同一组题目线索。参数 p 只由题库按 ID 读取。
const labels={yes:'是',no:'不是',both:'是也不是',irrelevant:'与此无关',close:'很接近了',solved:'猜中了',invalid:'请问能用是或否回答的问题'}
export const facts={
 elevator:[/矮|不高|个子小|身高太低|身高不够/,/够不[到着]|按不[到着]|碰不到|摸不[到着]|只[能够]+.{0,5}(十|10)楼|只够得着/,/伞.{0,10}(按|够|戳|点|碰|触)|用伞/],
 icecream:[/骗|说谎|谎话|谎言|瞒着/,/卖[光完]|售[罄完]|没货|冰淇淋没(?:有)?了|不卖了/,/甜食|少吃|不想让|不让.{0,5}吃|怕.{0,4}(蛀牙|发胖)/],
 photo:[/爷爷.{0,10}(拍|摄影|相机)|拍.{0,10}爷爷/,/缺了|不在|没.{0,7}(他|入镜|上镜|爷爷)|少了|照不到/,/去世|过世|死[去亡了]|离世|不在世/,/自拍|定时|延时/],
 library:[/听[不障]|失聪|聋/,/演习|火警|警[铃报]|火灾|警示灯/,/(咳|震动|振动|手势).{0,14}(提醒|通知|警示|注意|警告)|提醒.{0,8}咳/,/致谢|感谢|道谢|谢他|表示谢意/],
 lamp:[/灯塔|守塔|看塔/,/导航|引航|指[路引]|信号灯|灯塔.{0,5}灯/,/海难|触礁|撞礁|沉船|船.{0,5}(沉|出事|失事)/,/广播|新闻|收音机/],
 gift:[/小时候|小时|儿时|当年.{0,8}送|女儿.{0,8}送/,/吻|亲亲|亲了|装.{0,5}爱/,/保存|留着|珍藏|收藏|保管/,/回赠|还给|送回|送还|还她|还了/],
 taxi:[/老人|老太|奶奶|年迈|养老院|老年人/,/最后|告别|搬去|搬到|离开城市|临走/,/回忆|曾经|年轻时|以前|过去|故地|旧地/,/好意|善意|好心|不收钱|免费|关.{0,4}计价器|没收钱/],
 desert:[/热气球|气球/,/减[轻重]|扔掉|丢掉|抛[下弃掉]|扔.{0,4}行李/,/抽签|抽火柴|抽[长短]|抓阄/,/半根|短[的签]|最短|短火柴/],
 alarm:[/夏[令时]/,/机械|老式|没.{0,5}(更新|调整|调|改|同步|拨)|旧时间/,/一小时|一个小时|60分钟|1个?小时/],
 soupbowl:[/父亲|爸爸|老爸|父子/,/外地|打工|异地|不在家/,/视频|视讯|视像/,/回来|回家|团聚|分.{0,4}碗|一起吃一碗/]
}
const hints={
 elevator:[/身高|个子|雨伞|带伞|伞尖|帮忙|按钮|按键|手短/,/电梯.{0,3}(坏|故障|停电)|锻炼|健身|减肥|太高|很高|不矮/],
 icecream:[/妈妈|母亲|音乐|甜|冰激凌/,/真的卖完|车坏了|过敏|去世/],
 photo:[/爷爷|摄影|相机|拍照|照片/,/奶奶去世|被偷|走丢|失踪/],
 library:[/疏散|震动|振动|手势|咳嗽|听力|提醒/,/感冒|生病|借书|着凉/],
 lamp:[/轮船|船只|船|海边|失职|事故/,/卧室|台灯|故意|谋杀|停电/],
 gift:[/生日|读书|离家|父女|亲情/,/丢了|钻石|没钱|忘记/],
 taxi:[/城市|恋爱|工作|回顾|怀旧/,/多赚钱|宰客|迷路|骗钱|堵车/],
 desert:[/高空|坠落|下坠|漏气|跳下|空中|掉下/,/迷路|点火|生火|飞机|徒步/],
 alarm:[/自动更新|时间|时钟|拨快/,/闹钟坏|睡过头|时差|没响/],
 soupbowl:[/团圆|思念|想念|打电话/,/去世|死了|分手|节食/]
}
// 否定只修饰同一短句里紧随其后的线索，避免把「没用伞时按不到，雨天用伞」两处伞一起排除。
// 「够不到」「听不见」「没有调整」等本身就是题目线索，只检查匹配词之前的否定。
const denied=/(?:并非|绝非|从未|未曾|没有|没|不是|不曾|并不|不(?![到着见]|在照片里)|未|无)[^时后前却才]{0,6}$/
function evidence(parts,rule,key){
 let result=0
 const all=new RegExp(rule.source,'g')
 for(const part of parts){
  for(const m of part.matchAll(all)){
   if(!denied.test(part.slice(0,m.index)))return 1
   result=-1
  }
  // 有些题库原词比规则更具体。它们一样需要通过否定检查。
  const at=key?part.indexOf(key):-1
  if(at>=0){
   if(!denied.test(part.slice(0,at)))return 1
   result=-1
  }
 }
 return result
}
export function judgeSoup(p,question,guess){
 const id=p.id,q=question.replace(/[ \t]/g,'').replace(/是不是/g,'是').replace(/有没有/g,'有')
 const result=verdict=>({verdict,label:labels[verdict],note:''})
 const compact=s=>s.replace(/[\s，。！？、；,.?!;：:]/g,'')
 const text=compact(q),answer=compact(p.answer)
 if(guess&&text===answer)return result('solved')
 if(!guess&&/为什么|怎么|怎样|如何|哪[个里位种]|多少|什么|几个人|谁/.test(q))return result('invalid')
 const [positive,negative]=hints[id]
 const parts=q.split(/[，。！？、；,.?!;：:\r\n]|但(?:是)?|而是|其实|不过|所以|于是/).filter(Boolean)
 const found=facts[id].map((rule,i)=>evidence(parts,rule,p.keys[i]))
 const matches=found.includes(1)
 const wrong=found.includes(-1)||evidence(parts,negative)===1
 // 明确否定完整原文或整条线索时，不能靠同句中的另一个近义词抵消。
 const deniedWhole=phrase=>{
  const at=text.indexOf(phrase)
  return at>=0&&/(?:并非|绝非|不是|否认)$/.test(text.slice(0,at))
 }
 // 「提问」用于收集线索。只有玩家切换到「说出真相」才能结束全桌对局。
 if(guess){
  if(!wrong&&found.every(x=>x===1)&&!deniedWhole(answer)&&!p.keys.some(key=>deniedWhole(compact(key))))return result('solved')
  return result(matches?'close':'no')
 }
 if(wrong)return result(matches?'both':'no')
 const hint=evidence(parts,positive)
 return result(matches||hint===1?'yes':hint===-1?'no':'irrelevant')
}
