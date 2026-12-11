import React, { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';

const C = { bg:'#0B0E14', panel:'#071426', panel2:'#0D1B31', border:'#19365B', gold:'#F4C95D', blue:'#60A5FA', green:'#34D399', text:'#F5F7FA', muted:'#91A0AE', red:'#FCA5A5' };

export default function KarmicVideoStudio({ supabase }) {
  const [prompt, setPrompt] = useState('');
  const [duration, setDuration] = useState(30);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [job, setJob] = useState(null);

  const createVideo = async () => {
    const cleanPrompt = prompt.trim();
    if (!cleanPrompt) { setMessage('Pehle apne video ka topic ya command likhein.'); return; }
    if (cleanPrompt.length > 2000) { setMessage('Prompt 2,000 characters se chhota rakhein.'); return; }
    setBusy(true); setMessage('Secure backend se connection ho raha hai…'); setJob(null);
    try {
      const { data, error } = await supabase.functions.invoke('video-studio', {
        body: { action: 'create', prompt: cleanPrompt, duration_seconds: duration }
      });
      if (error) { setMessage(error.message || 'Backend request failed'); return; }
      if (data?.code === 'WORKER_NOT_CONFIGURED') {
        setMessage('Abhi free GPU worker connected nahi hai. Command submit nahi hui aur koi API call ya charge nahi laga.');
        return;
      }
      if (data?.error) { setMessage(data.error); return; }
      let current = data?.job || null;
      if (!current?.id) { setMessage('Backend se valid job ID nahi mili.'); return; }
      setJob(current);
      setMessage('Video job queue mein hai. Karmic progress check kar raha hai…');
      for (let attempt = 0; attempt < 90; attempt += 1) {
        if (current.status === 'completed' || current.status === 'failed') break;
        await new Promise(resolve => setTimeout(resolve, 4000));
        const { data: statusData, error: statusError } = await supabase.functions.invoke('video-studio', {
          body: { action: 'status', job_id: current.id }
        });
        if (statusError) { setMessage('Job submit ho gayi; status abhi check nahi ho pa raha. Baad mein Studio kholkar dobara check karein.'); break; }
        if (statusData?.job) { current = statusData.job; setJob(current); }
      }
      if (current.status === 'completed') setMessage('Video ready hai. Neeche result link khol sakte hain.');
      else if (current.status === 'failed') setMessage(current.error_message || 'Video generation fail hui.');
      else setMessage('Job abhi processing mein hai. Studio mein baad mein status dobara check karein.');
    } catch (error) {
      setMessage(error?.message || 'Video request complete nahi hui.');
    } finally { setBusy(false); }
  };

  const durations = [15, 30, 60, 180, 300];
  return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding:16, paddingBottom:120 }}>
    <View style={{ marginBottom:18 }}>
      <Text style={{ color:C.green, fontSize:10, fontWeight:'900', letterSpacing:2 }}>KARMIC • CREATIVE AI</Text>
      <Text style={{ color:C.text, fontSize:27, fontWeight:'900', marginTop:6 }}>Video Studio</Text>
      <Text style={{ color:C.muted, fontSize:13, lineHeight:20, marginTop:6 }}>Ek command do. Karmic ka planned workflow script, scenes, voiceover, subtitles aur editing ko ek saath coordinate karega.</Text>
    </View>
    <View style={{ backgroundColor:C.panel, borderWidth:1, borderColor:C.border, borderRadius:20, padding:16, marginBottom:13 }}>
      <Text style={{ color:C.text, fontSize:15, fontWeight:'800', marginBottom:9 }}>1. Video ka command</Text>
      <TextInput value={prompt} onChangeText={setPrompt} multiline maxLength={2000} placeholder="Example: Bihar ke itihaas par 1 minute ka Hindi fact video banao, voiceover aur subtitles ke saath…" placeholderTextColor={C.muted} textAlignVertical="top" style={{ minHeight:120, color:C.text, backgroundColor:'#030A16', borderColor:C.border, borderWidth:1, borderRadius:13, padding:12, fontSize:13, lineHeight:20 }} />
      <Text style={{ color:C.muted, fontSize:10, textAlign:'right', marginTop:5 }}>{prompt.length}/2000</Text>
      <Text style={{ color:C.text, fontSize:13, fontWeight:'800', marginTop:14, marginBottom:9 }}>2. Final video length</Text>
      <View style={{ flexDirection:'row', flexWrap:'wrap', gap:8 }}>
        {durations.map(seconds => <TouchableOpacity key={seconds} onPress={() => setDuration(seconds)} style={{ paddingHorizontal:13, paddingVertical:10, borderRadius:12, backgroundColor:duration===seconds?'rgba(52,211,153,.16)':'#0A1425', borderWidth:1, borderColor:duration===seconds?C.green:C.border }}>
          <Text style={{ color:duration===seconds?C.green:C.muted, fontWeight:'800', fontSize:12 }}>{seconds<60?seconds+' sec':seconds/60+' min'}</Text>
        </TouchableOpacity>)}
      </View>
      <TouchableOpacity onPress={createVideo} disabled={busy} style={{ marginTop:18, minHeight:50, borderRadius:14, backgroundColor:C.green, alignItems:'center', justifyContent:'center', opacity:busy ? 0.65 : 1 }}>
        {busy ? <ActivityIndicator color={C.bg}/> : <Text style={{ color:C.bg, fontWeight:'900', fontSize:14 }}>✦  Create video</Text>}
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
      <Text style={{ color:C.text, fontSize:13, fontWeight:'900', marginBottom:8 }}>Production pipeline</Text>
      {['Command → Script and scene plan','Scene generation → Wan / LTX GPU','Voiceover → Speech and music','Subtitles → Timing and captions','FFmpeg → Join clips and export MP4'].map((item,index)=><View key={item} style={{ flexDirection:'row', alignItems:'center', marginTop:8 }}><Text style={{ color:C.green, fontSize:12, fontWeight:'900', width:22 }}>{index+1}.</Text><Text style={{ color:C.muted, fontSize:12, flex:1 }}>{item}</Text></View>)}
      <Text style={{ color:C.gold, fontSize:11, lineHeight:17, marginTop:13 }}>Current stage: Studio interface added. A live video requires the Edge Function to be deployed and a GPU provider to be configured. No provider is called until that is explicitly configured.</Text>
    </View>
  </ScrollView>;
}
