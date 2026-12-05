"use client";
import {useEffect,useId,useRef,useState,type ReactNode} from "react";
import {Check,ChevronDown} from "lucide-react";

export type HealthSelectOption={value:string;label:string};

export function HealthSelect({
  value,
  options,
  onChange,
  disabled=false,
  ariaLabel,
  compact=false,
  size="md",
  icon,
  placeholder
}:{
  value:string;
  options:readonly HealthSelectOption[];
  onChange:(next:string)=>void;
  disabled?:boolean;
  ariaLabel?:string;
  compact?:boolean;
  size?:"sm"|"md";
  icon?:ReactNode;
  placeholder?:string;
}){
  const [open,setOpen]=useState(false);
  const [openUp,setOpenUp]=useState(false);
  const rootRef=useRef<HTMLDivElement|null>(null);
  const listId=useId();
  const matched=options.find(o=>o.value===value);
  const current=matched??(placeholder?undefined:options[0]);
  const displayLabel=current?.label??placeholder??value;
  const isPlaceholder=!current&&Boolean(placeholder);

  function toggleOpen(){
    if(!open&&rootRef.current){
      const rect=rootRef.current.getBoundingClientRect();
      setOpenUp(window.innerHeight-rect.bottom<220&&rect.top>220);
    }
    setOpen(prev=>!prev);
  }

  useEffect(()=>{
    if(!open)return;
    function handleOutside(e:MouseEvent){
      if(rootRef.current&&!rootRef.current.contains(e.target as Node))setOpen(false);
    }
    function handleKey(e:KeyboardEvent){
      if(e.key==="Escape")setOpen(false);
    }
    document.addEventListener("mousedown",handleOutside);
    document.addEventListener("keydown",handleKey);
    return()=>{
      document.removeEventListener("mousedown",handleOutside);
      document.removeEventListener("keydown",handleKey);
    };
  },[open]);

  return (
    <div ref={rootRef} className={`cg-hselect${compact?" cg-hselect--compact":""}${size==="sm"?" cg-hselect--sm":""}`}>
      <button
        type="button"
        className="cg-hselect-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        onClick={toggleOpen}
      >
        <span className="cg-hselect-main">
          {icon&&<span className="cg-hselect-icon" aria-hidden="true">{icon}</span>}
          <span className={`cg-hselect-value${isPlaceholder?" is-placeholder":""}`}>{displayLabel}</span>
        </span>
        <span className="cg-hselect-chevron" aria-hidden="true"><ChevronDown size={15}/></span>
      </button>
      {open&&!disabled&&(
        <ul id={listId} role="listbox" className={`cg-hselect-menu${openUp?" cg-hselect-menu--up":""}`}>
          {options.map(opt=>{
            const selected=opt.value===value;
            return (
              <li key={opt.value} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={`cg-hselect-option${selected?" is-selected":""}`}
                  onClick={()=>{
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {selected&&<Check size={14} aria-hidden="true"/>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
