package expo.modules.finkart;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.*;
import org.json.*;
import java.net.*;
import java.io.*;
import java.nio.charset.StandardCharsets;

public class SyncWorker extends Worker {
  public SyncWorker(@NonNull Context c,@NonNull WorkerParameters p){super(c,p);}
  private static String readBody(InputStream stream) throws IOException {ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buffer=new byte[4096];int n;while((n=stream.read(buffer))!=-1)out.write(buffer,0,n);return out.toString("UTF-8");}
  @NonNull @Override public Result doWork() {
    Context c=getApplicationContext(); JSONObject session=SessionStore.get(c);
    if(session==null || SessionStore.expired(c))return Result.success();
    Outbox.syncing=true;
    try {
      String user=session.getString("userId"), token=session.getString("token"), base=session.getString("apiUrl");
      if(!base.startsWith("https://"))return Result.failure();
      Outbox db=Outbox.get(c); JSONArray entries=db.list(user,true);
      for(int i=0;i<entries.length();i++) {
        JSONObject current=SessionStore.get(c);
        if(isStopped() || current==null || !user.equals(current.optString("userId")) || !token.equals(current.optString("token")))return Result.success();
        JSONObject entry=entries.getJSONObject(i), payload=new JSONObject(entry.getJSONObject("payload").toString());
        String method=payload.optString("__method","post"), target=payload.optString("__target","");
        if(target.startsWith("pending:")) {JSONObject dependency=db.dependency(user,target);if(dependency==null)return Result.retry();target=dependency.optString("_id",dependency.optString("id"));payload.put("baseRevision",dependency.getLong("revision"));}
        if(payload.has("__after")){JSONObject prior=db.dependency(user,payload.getString("__after"));if(prior==null)continue;payload.put("baseRevision",prior.getLong("revision"));}
        payload.remove("__after");payload.remove("__base");payload.remove("__method");payload.remove("__target");payload.remove("__result");
        HttpURLConnection conn=(HttpURLConnection)new URL(base+Outbox.path(entry.getString("kind"))+(target.isEmpty()?"":"/"+target)).openConnection();
        try {
          conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(30000);conn.setReadTimeout(60000);conn.setRequestMethod(method.toUpperCase(java.util.Locale.ROOT));conn.setDoOutput(true);
          conn.setRequestProperty("Authorization","Bearer "+token);conn.setRequestProperty("Content-Type","application/json");
          try(OutputStream out=conn.getOutputStream()){out.write(payload.toString().getBytes(StandardCharsets.UTF_8));}
          int status=conn.getResponseCode();
          if(status>=200 && status<300) {try(InputStream stream=conn.getInputStream()){db.result(entry.getString("id"),new JSONObject(readBody(stream)));} db.state(entry.getString("id"),"synced",null);continue;}
          if(status==401) {JSONObject latest=SessionStore.get(c);if(latest!=null && token.equals(latest.optString("token")))SessionStore.expire(c); return Result.success();}
          if(status==429 || status>=500)return Result.retry();
          String message="Server rejected entry ("+status+"). Review before retrying.";
          try(InputStream stream=conn.getErrorStream()) {if(stream!=null) {ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[1024];int n;while(bytes.size()<8192 && (n=stream.read(buffer))!=-1)bytes.write(buffer,0,n); JSONObject failure=new JSONObject(bytes.toString("UTF-8")); message=failure.optString("message",message);if(status==409)db.result(entry.getString("id"),failure);}}
          catch(Exception ignored){}
          db.state(entry.getString("id"),status==409?"conflict":"failed",message);
        } finally {conn.disconnect();}
      } return Result.success();
    } catch(Exception e) {return Result.retry();} finally {Outbox.syncing=false;}
  }
}
