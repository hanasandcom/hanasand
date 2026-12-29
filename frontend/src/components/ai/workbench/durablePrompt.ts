import {aiClientRequest} from '@/utils/ai/client'
import {toConversationPayload} from './conversationModel'

export async function saveBeforeDispatch(chat: AIConversation,user: AIConversationMessage,fresh: boolean){
    if(fresh){
        const created=await aiClientRequest('/ai/conversations',{method:'POST',body:JSON.stringify(toConversationPayload(chat))})
        if(!created.ok)throw new Error('Could not save the new chat. Message queued.')
    }
    const saved=await aiClientRequest('/ai/conversations/'+encodeURIComponent(chat.id)+'/messages',{
        method:'PUT',body:JSON.stringify(user),
    })
    if(!saved.ok)throw new Error('Could not save the message. Message queued.')
}

export function acknowledgePrompt(message: unknown,state: import('./useWorkbenchState').WorkbenchState){
    const receipt=message as {type: string;assistantMessageId?: string;conversationId?: string}
    if(receipt.type==='prompt_received'||receipt.type==='prompt_already_received'){
        const id=receipt.conversationId
        if(id && id===state.activeConversationIdRef.current && receipt.assistantMessageId)
            void state.setQueuedPromptsByConversation(prev=>({...prev,[id]:(prev[id]||[]).filter(item=>item.answerId!==receipt.assistantMessageId)}))
        return true
    }
    return false
}
