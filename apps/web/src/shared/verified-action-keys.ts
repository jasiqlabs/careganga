/** Accept only a complete verified effective-action response. Invalid data never becomes a grant. */
export function verifiedActionKeys(value:unknown):Set<string>|null{
 if(!value||typeof value!=="object"||!("actions" in value)||!Array.isArray(value.actions))return null;
 const keys=new Set<string>();
 for(const action of value.actions){
  if(!action||typeof action!=="object"||!("key" in action)||typeof action.key!=="string"||!action.key.trim())return null;
  keys.add(action.key);
 }
 return keys;
}
