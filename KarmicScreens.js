import React from 'react';
import {
  ActivityIndicator, Image, ScrollView, Text, TouchableOpacity, View,
} from 'react-native';

const C = { bg:'#0B0E14', panel:'#071426', panel2:'#0D1B31', border:'#19365B', gold:'#F4C95D', blue:'#60A5FA', emerald:'#34D399', text:'#F5F7FA', muted:'#91A0AE', purple:'#B78BFA' };
const txt = { color:C.text };
const pill = { borderWidth:1,borderColor:C.border,backgroundColor:'#0A1425',borderRadius:18,paddingHorizontal:12,paddingVertical:7 };
const card = { backgroundColor:C.panel,borderWidth:1,borderColor:C.border,borderRadius:22,padding:16,marginBottom:13 };

function Tag({children, gold=false}) { return <View style={[pill,{marginRight:7,marginBottom:7,borderColor:gold?'#806A31':C.border,backgroundColor:gold?'rgba(244,201,93,.10)':'#0A1425'}]}><Text style={{color:gold?C.gold:C.blue,fontSize:11,fontWeight:'700'}}>{children}</Text></View>; }
function Heading({children, right}) { return <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:12}}><Text style={{color:C.text,fontSize:17,fontWeight:'800'}}>{children}</Text>{right}</View>; }
function Action({label,onPress,primary=false}) { return <TouchableOpacity onPress={onPress} style={{flex:1,alignItems:'center',justifyContent:'center',paddingVertical:12,borderRadius:14,backgroundColor:primary?C.gold:'#0B1424',borderWidth:1,borderColor:primary?C.gold:C.border}}><Text style={{color:primary?'#17130A':C.text,fontWeight:'800',fontSize:12}}>{label}</Text></TouchableOpacity>; }

export function ProfileScreen({publicId,profileName,handle,avatarUrl,coverUrl,bio,area,reputation,walletBalance,monthlyCoinsRemaining,skills=[],interests=[],badges=[],completedCount=0,trustCount=0,posts=[],requests=[],savedPosts=[],tab='posts',onTab,onEdit,onChooseAvatar,onChooseCover,onWallet,onSignOut,onLike,onShare,onTip,onBookmark,onOpenMedia,loading=false}) {
  const selected = tab==='requests'?requests:tab==='saved'?savedPosts:posts;
  const score = n => Number(n||0).toFixed(1);
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingBottom:28}}>
    <TouchableOpacity activeOpacity={0.92} onPress={onChooseCover} style={{height:142,backgroundColor:'#102B55',borderRadius:22,overflow:'hidden',borderWidth:1,borderColor:C.border,marginBottom:0}}>
      {coverUrl ? <Image source={{uri:coverUrl}} style={{width:'100%',height:'100%'}} resizeMode="cover"/> : <View style={{flex:1,backgroundColor:'#07152D',flexDirection:'row'}}><View style={{flex:1,backgroundColor:'#102B55'}}/><View style={{flex:1,backgroundColor:'#202B38'}}/></View>}
      <View style={{position:'absolute',right:10,bottom:10,backgroundColor:'rgba(11,14,20,.82)',paddingHorizontal:10,paddingVertical:6,borderRadius:12}}><Text style={{color:C.text,fontSize:10,fontWeight:'800'}}>✎ Change cover</Text></View>
    </TouchableOpacity>
    <View style={{paddingHorizontal:4,marginTop:-44,flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between'}}>
      <TouchableOpacity activeOpacity={0.9} onPress={onChooseAvatar} style={{width:94,height:94,borderRadius:50,borderWidth:3,borderColor:C.bg,backgroundColor:'#132A42',overflow:'hidden',alignItems:'center',justifyContent:'center'}}>
        {avatarUrl?<Image source={{uri:avatarUrl}} style={{width:'100%',height:'100%'}}/>:<Text style={{color:C.gold,fontSize:32,fontWeight:'900'}}>{(profileName||'K').trim().charAt(0).toUpperCase()}</Text>}
      </TouchableOpacity>
      <TouchableOpacity onPress={onEdit} style={[pill,{marginBottom:7,borderColor:'#806A31'}]}><Text style={{color:C.text,fontWeight:'700'}}>✎  Edit Profile</Text></TouchableOpacity>
    </View>
    <View style={{paddingHorizontal:5,paddingTop:10,paddingBottom:15}}>
      <Text style={{color:C.text,fontSize:25,fontWeight:'800'}}>{profileName||'Community member'} <Text style={{color:C.blue,fontSize:17}}>✦</Text></Text>
      <Text style={{color:C.muted,fontSize:12,marginTop:2}}>@{handle||'karmic.member'}</Text>
      <Text style={{color:C.gold,fontSize:11,fontWeight:'900',marginTop:4}}>Karmic ID: {publicId||'Generating...'}</Text>
      <Text style={{color:C.gold,fontSize:12,marginTop:8}}>⌖ {area||'Location not added'}  •  10 km zone</Text>
      <Text style={{color:C.emerald,fontSize:11,fontWeight:'800',marginTop:7}}>✦ {Number(trustCount||0).toLocaleString('en-IN')} Trust Points received</Text>
      <Text style={{color:'#D2DCE8',fontSize:14,lineHeight:21,marginTop:10}}>{bio||'Add a short introduction to your neighbourhood profile.'}</Text>
    </View>
    <TouchableOpacity onPress={onWallet} style={[card,{borderColor:'#75612D',backgroundColor:'#0B1A30',marginBottom:14}]}>
      <Text style={{color:C.gold,fontSize:10,fontWeight:'900',letterSpacing:1}}>KARMIC WALLET  •  1,500 FREE / MONTH</Text>
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:7}}>
        <View><Text style={{color:C.gold,fontSize:25,fontWeight:'900'}}>◉ {Number(walletBalance||0).toLocaleString('en-IN')} Coins</Text><Text style={{color:C.muted,fontSize:11,marginTop:2}}>{Number(monthlyCoinsRemaining||0).toLocaleString('en-IN')} monthly free coins remaining</Text></View>
        <View style={{backgroundColor:C.gold,borderRadius:13,paddingHorizontal:14,paddingVertical:12}}><Text style={{color:'#17130A',fontWeight:'900'}}>Buy Coins</Text><Text style={{color:'#34290D',fontSize:10}}>1k = ₹20</Text></View>
      </View>
    </TouchableOpacity>
    <View style={card}>
      <Heading right={<Tag gold>{score(reputation?.overall_reputation_score)} ★ · {completedCount} tasks</Tag>}>✦  3-Category Reputation</Heading>
      <View style={{flexDirection:'row',gap:8}}>
        {[['Body Language',reputation?.body_language_score,C.gold],['Style',reputation?.style_score,C.blue],['Reputation',reputation?.reputation_score,C.purple]].map(([label,value,color])=><View key={label} style={{flex:1,backgroundColor:'#030A16',borderRadius:13,padding:10}}><Text style={{color,fontSize:20,fontWeight:'900'}}>{score(value)}</Text><Text style={{color:C.muted,fontSize:9,marginTop:4}}>{label}</Text><View style={{height:4,backgroundColor:'#1C2C40',borderRadius:4,marginTop:9}}><View style={{height:4,width:Math.max(0,Math.min(100,Number(value||0)*20))+'%',backgroundColor:color,borderRadius:4}}/></View></View>)}
      </View>
    </View>
    <View style={card}>
      <Text style={{color:C.muted,fontSize:12,fontWeight:'700',marginBottom:9}}>Trust Badges</Text><View style={{flexDirection:'row',flexWrap:'wrap'}}>{badges.length?badges.map((x,i)=><Tag key={'b'+i} gold>{x}</Tag>):<Text style={{color:C.muted,fontSize:12}}>No badges yet</Text>}</View>
      <Text style={{color:C.muted,fontSize:12,fontWeight:'700',marginTop:9,marginBottom:9}}>Skills</Text><View style={{flexDirection:'row',flexWrap:'wrap'}}>{skills.length?skills.map((x,i)=><Tag key={'s'+i} gold>{x}</Tag>):<Text style={{color:C.muted,fontSize:12}}>Add your skills</Text>}</View>
      <Text style={{color:C.muted,fontSize:12,fontWeight:'700',marginTop:9,marginBottom:9}}>Interests</Text><View style={{flexDirection:'row',flexWrap:'wrap'}}>{interests.length?interests.map((x,i)=><Tag key={'i'+i}>{x}</Tag>):<Text style={{color:C.muted,fontSize:12}}>Add your interests</Text>}</View>
    </View>
    <View style={{flexDirection:'row',backgroundColor:'#071426',borderRadius:17,borderWidth:1,borderColor:C.border,padding:4,marginBottom:13}}>
      {['posts','requests','saved'].map(key=><TouchableOpacity key={key} onPress={()=>onTab(key)} style={{flex:1,paddingVertical:12,borderRadius:13,alignItems:'center',backgroundColor:tab===key?'#17263A':'transparent'}}><Text style={{color:tab===key?C.gold:C.muted,fontWeight:'800',textTransform:'capitalize'}}>{key}</Text></TouchableOpacity>)}
    </View>
    {loading?<ActivityIndicator color={C.gold} style={{margin:20}}/>:selected.map(item=><View key={item.id} style={card}>
      <Text style={{color:C.text,fontWeight:'800',fontSize:14}}>{item.profile?.display_name||profileName} <Text style={{color:C.blue}}>✦</Text></Text>
      <Text style={{color:C.gold,fontSize:10,marginTop:5}}>{item.category||'Community'}  •  {typeof item.distance==='number'?item.distance.toFixed(1)+' km':'Nearby'}</Text>
      <Text style={{color:C.text,fontSize:16,fontWeight:'700',marginTop:12}}>{item.title}</Text>
      {!!item.description&&<Text style={{color:'#CAD5E2',fontSize:13,lineHeight:20,marginTop:7}}>{item.description}</Text>}
      {item.media_type==='image' && item.media_url ? <TouchableOpacity onPress={()=>onOpenMedia?.(item)}><Image source={{uri:item.media_url}} style={{width:'100%',height:190,borderRadius:15,marginTop:11,backgroundColor:'#030A16'}} resizeMode="cover"/><Text style={{color:C.muted,fontSize:9,textAlign:'right',marginTop:4}}>Tap to expand</Text></TouchableOpacity> : null}
      {item.media_type==='video' && item.media_url ? <TouchableOpacity onPress={()=>onOpenMedia?.(item)} style={{height:150,borderRadius:15,marginTop:11,backgroundColor:'#030A16',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.border}}><Text style={{color:C.gold,fontWeight:'800'}}>▶ Open full-screen video</Text></TouchableOpacity> : null}
      <View style={{flexDirection:'row',gap:7,marginTop:13}}><Action label={'♡ '+(item.likesCount||0)} onPress={()=>onLike?.(item)}/><Action label={'↗ '+(item.sharesCount||0)} onPress={()=>onShare?.(item)}/><Action label="◉ Tip" onPress={()=>onTip?.(item)} primary/><Action label="♧" onPress={()=>onBookmark?.(item)}/></View>
    </View>)}
    <TouchableOpacity onPress={onSignOut} style={{padding:14,alignItems:'center'}}><Text style={{color:C.muted,fontWeight:'700'}}>Sign out</Text></TouchableOpacity>
  </ScrollView>;
}

function relativeTime(value) {
  if (!value) return '';
  const diff=Math.max(0,Date.now()-new Date(value).getTime());
  const minutes=Math.floor(diff/60000);
  if(minutes<1) return 'now';
  if(minutes<60) return minutes+'m ago';
  const hours=Math.floor(minutes/60);
  if(hours<24) return hours+'h ago';
  const days=Math.floor(hours/24);
  return days===1?'Yesterday':days+'d ago';
}

export function ChatScreen({requests=[],previews={},currentUserId,onOpenChat,loading=false}) {
  const active=requests.filter(x=>x && (x.status==='accepted'||x.status==='completed') && x.accepted_by);
  return <ScrollView contentContainerStyle={{paddingBottom:24}}>
    <Text style={{color:C.text,fontSize:24,fontWeight:'900'}}>Hyperlocal Chat</Text>
    <Text style={{color:C.muted,fontSize:12,marginTop:5,marginBottom:18}}>Coordinate favours, handovers & dual-side completion</Text>
    {loading?<ActivityIndicator color={C.gold}/>:active.length?active.map(item=><TouchableOpacity key={item.id} onPress={()=>onOpenChat(item)} style={[card,{flexDirection:'row',alignItems:'center'}]}>
      <View style={{width:52,height:52,borderRadius:28,backgroundColor:'#142B43',borderWidth:1,borderColor:'#7A6939',alignItems:'center',justifyContent:'center'}}><Text style={{color:C.gold,fontWeight:'900',fontSize:18}}>{((item.requester_id===currentUserId?item.helperProfile?.display_name:item.requesterProfile?.display_name)||'K').charAt(0).toUpperCase()}</Text></View>
      <View style={{flex:1,marginLeft:13}}><Text style={{color:C.text,fontWeight:'800',fontSize:15}}>{item.requester_id===currentUserId?(item.helperProfile?.display_name||'Neighbour'):(item.requesterProfile?.display_name||'Neighbour')}</Text><Text numberOfLines={1} style={{color:C.gold,fontSize:10,marginTop:4}}>Favour: {item.title}</Text><Text numberOfLines={1} style={{color:C.muted,fontSize:12,marginTop:5}}>{previews[item.id]?.body || 'Tap to open conversation'}</Text></View>
      <View style={{alignItems:'flex-end'}}><Text style={{color:C.muted,fontSize:10}}>{relativeTime(previews[item.id]?.created_at || item.created_at)}</Text>{previews[item.id]?.unread ? <View style={{marginTop:7,minWidth:20,height:20,borderRadius:10,backgroundColor:C.gold,alignItems:'center',justifyContent:'center',paddingHorizontal:5}}><Text style={{color:'#17130A',fontSize:10,fontWeight:'900'}}>{previews[item.id].unread}</Text></View>:null}</View>
    </TouchableOpacity>):<Text style={{color:C.muted,textAlign:'center',marginTop:35}}>Accepted favours ke chats yahan dikhenge.</Text>}
  </ScrollView>;
}

export function AlertsScreen({notifications=[],onOpen,onMarkRead,loading=false}) {
  const unread=notifications.filter(x=>!x.read_at).length;
  return <ScrollView contentContainerStyle={{paddingBottom:24}}>
    <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',marginBottom:5}}><Text style={{color:C.text,fontSize:23,fontWeight:'900'}}>Activity & Alerts</Text><TouchableOpacity onPress={onMarkRead} style={[pill,{borderColor:'#75612D'}]}><Text style={{color:C.gold,fontSize:11,fontWeight:'800'}}>✓ Mark read</Text></TouchableOpacity></View>
    <Text style={{color:C.muted,fontSize:12,marginBottom:16}}>{unread} unread updates</Text>
    {loading?<ActivityIndicator color={C.gold}/>:notifications.map(item=><TouchableOpacity key={item.id} onPress={()=>onOpen(item)} style={[card,{flexDirection:'row',alignItems:'flex-start',borderColor:item.read_at?C.border:'#806A31'}]}>
      <View style={{width:42,height:42,borderRadius:24,backgroundColor:'#132A43',alignItems:'center',justifyContent:'center',marginRight:12}}><Text style={{color:C.gold,fontSize:19}}>{String(item.kind||'').includes('coin')?'◉':String(item.kind||'').includes('like')?'♥':'✓'}</Text></View>
      <View style={{flex:1}}><Text style={{color:C.text,fontWeight:'800',fontSize:14}}>{item.title}</Text><Text style={{color:C.muted,fontSize:12,lineHeight:18,marginTop:5}}>{item.body}</Text></View>
      <Text style={{color:C.muted,fontSize:9,marginLeft:6}}>{relativeTime(item.created_at)}</Text>
    </TouchableOpacity>)}
  </ScrollView>;
}
