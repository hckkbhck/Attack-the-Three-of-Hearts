import {roster} from '../squad/protocol.mjs';
export const sizes={pilot46:1200,fit46:6800,cal46:960,dev46:640,seal46:2400,confirm46:3200,pilot42:1200,fit42:6000,cal42:960,dev42:640,seal42:2400,confirm42:3200,confirm38:6400,pilot38:1600,fit38:5200,cal38:1000,dev38:640,seal38:3200,rare34:8000,fit34:4000,late34:6400,cal34:1200,dev34:640,seal34:3200,fit31:3600,late31:4400,cal31:960,dev31:640,seal31:3200,fit28:4000,late28:4000,cal28:960,dev28:640,seal28:3200,fit25:4800,late25:4800,cal25:1000,dev25:800,seal25:3200,rep22:8000,dev22:600,seal22:1600,fit19:3200,dev19:400,more19:4800,trial19:640,seal19:2000,confirm15:3200,fit15:4800,dev15:480,trial15:640,seal15:1800,source12:1600,cal12:640,probe12:400,fit12:2400,dev12:640,seal12:1600,smoke9:32,dev9:320,fit9:2400,tune9:640,more9:4800,extra9:800,alpha9:1200,beta9:1200,fit8:3600,dev8:1200,more8:7200,tune8:1200,test8:3600};
export function table(s,i,spec,train,early=false) {
  const pool=Math.floor(i/4)%4;
  let normal=['G2','E','deep','D'][pool],red=['D','R','D','R'][pool];
  const targetRed=i%2===1||(early&&train&&s.heartOwner===s.diamond);
  if(early&&pool===3){normal='rollJoint';red='rollPolicy';}
  if(train) {
    if(targetRed) red=early?'rollPolicy':'D'; else normal=early?'rollJoint':'G2';
  } else {
    const [side,mode]=spec.split('/');
    if(side==='red') red=mode; else normal=mode;
  }
  const a=roster(s,i,normal+'/'+red);
  if(train) {
    if(targetRed) a.seat=i%4===1?s.heartOwner:s.diamond;
    a.styles[a.seat]='collect8';
  }
  return {...a,pool,back:early?(targetRed?'rollPolicy':'rollJoint'):targetRed?'D':'G2'};
}
