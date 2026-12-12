import React, { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

const C = { bg:'#0B0E14', panel:'#071426', panel2:'#0D1B31', border:'#19365B', gold:'#F4C95D', blue:'#60A5FA', green:'#34D399', text:'#F5F7FA', muted:'#91A0AE', red:'#FCA5A5' };

export default function KarmicVideoStudio({ supabase }) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(8);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [job, setJob] = useState(null);

  const createVideo = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) { setMessage('Pehle apne video ka topic ya command likhein.'); return; }
    if (cleanPrompt.length > 2000) { setMessage('Prompt 2,000 characters se chhota rakhein.'); return; }
    setBusy(true); setMessage('Secure cloud video API se connection ho raha hai…'); setJob(null);
    try {
      const { data, error } = await supabase.functions.invoke('video-studio', {
        body: { action: 'create', prompt: cleanPrompt, duration_seconds: duration }
      });
      if (error) { setMessage(error.message || 'Backend request failed'); return; }
      if (data?.code === 'PROVIDER_QUEUE_FULL') {
        setJob(data.job || null);
        setMessage('Agnes ki free video queue abhi full hai. Thodi der baad ek baar phir try karein; abhi video request accept nahi hui.');
        return;
      }
      if (data?.code === 'PROVIDER_RATE_LIMITED') {
        setJob(data.job || null);
        setMessage('Agnes ki request limit abhi reach ho gayi hai. Rate limit reset hone ke baad dobara try karein.');
        return;
      }
      if (data?.code === 'VIDEO_PROVIDER_NOT_CONFIGURED') {
        setMessage('Cloud video API abhi connect nahi hai. Supabase mein AGNES_API_KEY secret add karna hoga. Koi API call ya charge nahi laga.');
        return;
      }
      if (data?.error) { setMessage(data.error); return; }
      let current = data?.job || null;
      if (!current?.id) { setMessage('Backend se valid job ID nahi mili.'); return; }
      setJob(current);
      setMessage('Cloud video generate ho raha hai…');
      for (let attempt = 0; attempt < 90; attempt += 1) {
        if (current.status === 'completed' || current.status === 'failed') break;
        await new Promise(resolve => setTimeout(resolve, 4000));
        const { data: statusData, error: statusError } = await supabase.functions.invoke('video-studio', {
          body: { action: 'status', job_id: current.id }
        });
        if (statusError) { setMessage('Job submit ho gayi; status abhi check nahi ho pa raha. Baad mein Studio kholkar dobara check karein.'); break; }
        if (statusData?.job) { current = statusData.job; setJob(current); }
      }
      if (current.status === 'completed' && current.result_url) setMessage('Video ready hai. Neeche result link khol sakte hain.');
      else if (current.status === 'failed') setMessage(current.error_message || 'Video generation fail hui.');
      else setMessage('Video abhi processing mein hai. Studio mein baad mein status dobara check karein.');
    } catch (error) {
      setMessage(error?.message || 'Video request complete nahi hui.');
    } finally { setBusy(false); }
  };

  const durations = [4, 8, 12];
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding:16, paddingBottom:120 }}>
    <View style={{ marginBottom:18 }}>
      <Text style={{ color:C.green, fontSize:10, fontWeight:'900', letterSpacing:2 }}>KARMIC • CREATIVE AI</Text>
      <Text style={{ color:C.text, fontSize:27, fontWeight:'900', marginTop:6 }}>Video Studio</Text>
      <Text style={{ color:C.muted, fontSize:13, lineHeight:20, marginTop:6 }}>Ek command do aur cloud AI se ek short vertical video clip banao. Tumhare phone ko GPU ki zarurat nahi.</Text>
    </View>
    <View style={{ backgroundColor:C.panel, borderWidth:1, borderColor:C.border, borderRadius:20, padding:16, marginBottom:13 }}>
      <Text style={{ color:C.text, fontSize:15, fontWeight:'800', marginBottom:9 }}>1. Video ka command</Text>
      <TextInput value={prompt} onChangeText={setPrompt} multiline maxLength={2000} placeholder="Example: Bihar ke itihaas par ek cinematic Hindi vertical video clip banao…" placeholderTextColor={C.muted} textAlignVertical="top" style={{ minHeight:120, color:C.text, backgroundColor:'#030A16', borderColor:C.border, borderWidth:1, borderRadius:13, padding:12, fontSize:13, lineHeight:20 }} />
      <Text style={{ color:C.muted, fontSize:10, textAlign:'right', marginTop:5 }}>{prompt.length}/2000</Text>
      <Text style={{ color:C.text, fontSize:13, fontWeight:'800', marginTop:14, marginBottom:9 }}>2. Clip length</Text>
      <View style={{ flexDirection:'row', flexWrap:'wrap', gap:8 }}>
        {durations.map(seconds => <TouchableOpacity key={seconds} onPress={() => setDuration(seconds)} style={{ paddingHorizontal:13, paddingVertical:10, borderRadius:12, backgroundColor:duration===seconds?'rgba(52,211,153,.16)':'#0A1425', borderWidth:1, borderColor:duration===seconds?C.green:C.border }}>
          <Text style={{ color:duration===seconds?C.green:C.muted, fontWeight:'800', fontSize:12 }}>{seconds+' sec'}</Text>
        </TouchableOpacity>)}
      </View>
      <TouchableOpacity onPress={createVideo} disabled={busy} style={{ marginTop:18, minHeight:50, borderRadius:14, backgroundColor:C.green, alignItems:'center', justifyContent:'center', opacity:busy ? 0.65 : 1 }}>
        {busy ? <ActivityIndicator color={C.bg}/> : <Text style={{ color:C.bg, fontWeight:'900', fontSize:14 }}>✦  Create video clip</Text>}
      </TouchableOpacity>
      {!!message && <Text style={{ color:C.gold, fontSize:12, lineHeight:18, marginTop:12 }}>{message}</Text>}
      {job ? <View style={{ marginTop:12, padding:12, borderRadius:12, backgroundColor:'#030A16', borderWidth:1, borderColor:C.border }}>
        <Text style={{ color:C.text, fontWeight:'800', fontSize:12 }}>Job: {job.status || 'queued'}</Text>
        {job.error_message ? <Text style={{ color:C.red, fontSize:11, marginTop:6 }}>{job.error_message}</Text> : null}
        {job.result_url ? <TouchableOpacity onPress={() => { if (typeof Linking !== 'undefined') Linking.openURL(job.result_url); }}><Text style={{ color:C.green, fontSize:12, marginTop:8, fontWeight:'800' }}>Open finished video</Text></TouchableOpacity> : null}
        <Text selectable style={{ color:C.muted, fontSize:9, marginTop:6 }}>Job ID: {job.id}</Text>
      </View> : null}
    </View>
    <View style={{ backgroundColor:C.panel2, borderWidth:1, borderColor:C.border, borderRadius:18, padding:15 }}>
      <Text style={{ color:C.text, fontSize:13, fontWeight:'900', marginBottom:8 }}>Cloud generation pipeline</Text>
      {['Prompt → Agnes cloud video model','Cloud queue → Video processing','Result URL → Karmic Studio'].map((item,index)=><View key={item} style={{ flexDirection:'row', alignItems:'center', marginTop:8 }}><Text style={{ color:C.green, fontSize:12, fontWeight:'900', width:22 }}>{index+1}.</Text><Text style={{ color:C.muted, fontSize:12, flex:1 }}>{item}</Text></View>)}
      <Text style={{ color:C.gold, fontSize:11, lineHeight:17, marginTop:13 }}>This first integration creates one 4–12 second clip. Multi-scene long videos, voiceover, subtitle timing and final MP4 stitching are a separate next phase. The provider key stays on Supabase, never in the app.</Text>
    </View>
  </ScrollView>;
}
