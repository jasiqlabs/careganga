"use client";
import {useEffect,useId,useRef,useState} from "react";

export type HealthSelectOption={value:string;label:string};

export function HealthSelect({
  value,
  options,
  onChange,
  disabled=false,
  ariaLabel,
  compact=false,
  size="md"
}:{
  value:string;
  options:readonly HealthSelectOption[];
  onChange:(next:string)=>void;
  disabled?:boolean;
  ariaLabel?:string;
  compact?:boolean;
  size?:"sm"|"md";
}){
  const [open,setOpen]=useState(false);
  const rootRef=useRef<HTMLDivElement|null>(null);
  const listId=useId();
  const current=options.find(o=>o.value===value)??options[0];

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
        onClick={()=>setOpen(prev=>!prev)}
      >
        <span className="cg-hselect-value">{current?.label??value}</span>
        <span className="cg-hselect-chevron" aria-hidden="true">▾</span>
      </button>
      {open&&!disabled&&(
        <ul id={listId} role="listbox" className="cg-hselect-menu">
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
                  {selected&&<span aria-hidden="true">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
