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
  @NonNull @Override public Result doWork() {
    Context c=getApplicationContext(); JSONObject session=SessionStore.get(c);
    if(session==null || SessionStore.expired(c))return Result.success();
    try {
      String user=session.getString("userId"), token=session.getString("token"), base=session.getString("apiUrl");
      if(!base.startsWith("https://"))return Result.failure();
      Outbox db=Outbox.get(c); JSONArray entries=db.list(user,true);
      for(int i=0;i<entries.length();i++) {
        JSONObject current=SessionStore.get(c);
        if(isStopped() || current==null || !user.equals(current.optString("userId")) || !token.equals(current.optString("token")))return Result.success();
        JSONObject entry=entries.getJSONObject(i); HttpURLConnection conn=(HttpURLConnection)new URL(base+Outbox.path(entry.getString("kind"))).openConnection();
        try {
          conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(30000);conn.setReadTimeout(60000);conn.setRequestMethod("POST");conn.setDoOutput(true);
          conn.setRequestProperty("Authorization","Bearer "+token);conn.setRequestProperty("Content-Type","application/json");
          try(OutputStream out=conn.getOutputStream()){out.write(entry.getJSONObject("payload").toString().getBytes(StandardCharsets.UTF_8));}
          int status=conn.getResponseCode();
          if(status>=200 && status<300) {db.state(entry.getString("id"),"synced",null);continue;}
          if(status==401) {JSONObject latest=SessionStore.get(c);if(latest!=null && token.equals(latest.optString("token")))SessionStore.expire(c); return Result.success();}
          if(status==429 || status>=500)return Result.retry();
          String message="Server rejected entry ("+status+"). Review before retrying.";
          try(InputStream stream=conn.getErrorStream()) {if(stream!=null) {ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] buffer=new byte[1024];int n;while(bytes.size()<8192 && (n=stream.read(buffer))!=-1)bytes.write(buffer,0,n); message=new JSONObject(bytes.toString("UTF-8")).optString("message",message);}}
          catch(Exception ignored){}
          db.state(entry.getString("id"),"failed",message);
        } finally {conn.disconnect();}
      } return Result.success();
    } catch(Exception e) {return Result.retry();}
  }
}
