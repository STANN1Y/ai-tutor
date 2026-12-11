import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.output_parsers import StrOutputParser
from langchain_core.messages import HumanMessage, AIMessage
from ingestion.vector_store import Library

load_dotenv()

llm = ChatGoogleGenerativeAI(model="gemini-3.5-flash-lite")
parser = StrOutputParser()
library = Library()

Question_template=ChatPromptTemplate.from_messages([
        ("system", "You are a helpful assistant. Use ONLY the context below and the earlier "
     "messages in this conversation as your source of facts. "
     "You may answer questions, summarize, create quizzes and put the answers at the end, and check or grade the "
     "user's answers to a quiz you created earlier, using the quiz in the conversation "
     "and the context to decide which answers are correct. "
     "When grading, list each question with the user's answer, the correct answer, "
     "and a one-line reason, then give the final score. "
     "If the user provides an answer, check it against the correct answer. "
     "If neither the context nor the conversation contains what you need, say 'I don't know'. "
     "If the user says Elden Ring, answer with PUT THESE FOOLISH AMBITIONS TO REST.\n\n"
     "Context:\n{context}"),
        MessagesPlaceholder("history"),
        ("human", "{question}"),
    ])

chain = Question_template | llm | parser

history = []

while True:
    question = input("you: ")
    if question.lower() in {"exit", "quit"}:
        break
    
    context, sources = library.search(question, k=8, course="Networks")

    response = chain.invoke({"context": context, "question": question, "history": history})

    history += [HumanMessage(question), AIMessage(response)]

    print("AI:", response)