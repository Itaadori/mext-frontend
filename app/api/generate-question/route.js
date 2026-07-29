import { NextResponse } from "next/server";

export async function POST(request) {
  // Nanti di sini kita akan memasukkan kode untuk memanggil Claude/OpenAI
  
  // Untuk sekarang, kita kirim respons pura-pura (dummy) 
  // agar error 404 hilang dan kamu bisa mengetes fiturnya
  return NextResponse.json({
    topic_cluster: "Number Theory",
    difficulty_stage: "Medium",
    prompt_text: "Let $n$ be an integer. Prove that $n^2 + n$ is always even."
  });
}