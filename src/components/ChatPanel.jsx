import { useState } from "react";

export default function ChatPanel({ socket, messages, disabled }) {
  const [text, setText] = useState("");

  function submit(event) {
    event.preventDefault();
    if (!text.trim()) return;
    socket.emit("chat:message", { text });
    setText("");
  }

  return (
    <section className="chat-panel">
      <div className="chat-log">
        {messages.map((message) => (
          <p key={message.id} className={message.type === "system" ? "system" : ""}>
            {message.type === "system" ? "" : <strong>{message.nickname}: </strong>}
            {message.text}
          </p>
        ))}
      </div>
      <form onSubmit={submit}>
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={disabled}
          placeholder={disabled ? "출제자는 채팅할 수 없습니다" : "정답을 입력하세요"}
        />
        <button disabled={disabled || !text.trim()}>전송</button>
      </form>
    </section>
  );
}
