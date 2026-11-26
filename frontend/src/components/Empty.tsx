import React, { useEffect, useRef, useState } from "react";
import { AudioLines, UploadCloud } from "lucide-react";

export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: () => void;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <AudioLines size={30} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action && (
        <button className="secondary" onClick={action}>
          <UploadCloud size={17} />
          Upload a recording
        </button>
      )}
    </div>
  );
}
