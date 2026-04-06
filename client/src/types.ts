export type PlayerState = {
  socketId: string;
  userId: string;
  x: number;
  y: number;
  displayName: string;
  color: string;
};

export type ChatMessage = {
  roomId: string;
  fromUserId: string;
  fromDisplayName: string;
  text: string;
  at: number;
};

export type ActiveChat = {
  roomId: string;
  peerUserId: string;
  peerDisplayName: string;
  messages: ChatMessage[];
};
