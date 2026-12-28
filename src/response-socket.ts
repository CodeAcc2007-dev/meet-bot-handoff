import {WebSocket} from "ws";
import {openAIKey} from "./connection.ts";

// One independent response per connection. Opening it carries no prompt, audio
// or transcript. Fall back to HTTP only if nothing has been submitted.
export function prepareResponse() {
  const key=openAIKey();
  if (!key) return;
  const socket=new WebSocket("wss://api.openai.com/v1/responses",{
    headers:{Authorization:"Bearer "+key},handshakeTimeout:4000,maxPayload:1024*1024,
    perMessageDeflate:false
  });
  return responseChannel(socket);
}

export function responseChannel(socket:WebSocket) {
  let submitted=false;
  socket.on("error",()=>{ /* A handshake failure leaves HTTP available. */ });
  return {
    close() {socket.close();},
    send(body:string) {
      if(submitted) throw Error("A response was already submitted.");
      if(socket.readyState!==WebSocket.OPEN)return;
      submitted=true;
      return new Promise<Record<string,unknown>>((resolve,reject)=>{
        const timeout=setTimeout(()=>socket.terminate(),12_000);
        socket.once("close",()=>{
          clearTimeout(timeout);
          reject(Error("The response connection closed."));
        });
        socket.on("message",data=>{
          try {
            const event=JSON.parse(data.toString());
            if(event.type==="response.completed" && event.response) resolve(event.response);
            else if(["response.failed","response.incomplete","error"].includes(event.type)) {
              reject(Error("OpenAI response failed."));
            } else return;
          } catch {reject(Error("Invalid response event."));}
          clearTimeout(timeout);
          socket.close();
        });
        socket.send(JSON.stringify({type:"response.create",...JSON.parse(body)}));
      });
    }
  };
}

export type ResponseChannel=ReturnType<typeof responseChannel>;
