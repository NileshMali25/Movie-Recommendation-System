# 🎬 Movie Recommendation System

A Machine Learning-based Movie Recommendation System that helps users discover movies based on their preferences. The application uses **TF-IDF Vectorization and Cosine Similarity** to recommend similar movies, along with TMDB API integration to fetch movie information.

## 🚀 Live Demo

[**Click Here to Explore the Movie Recommendation System**](https://movie-recommendation-system-dq6hdnexgtbtwcmmgbezyv.streamlit.app/)

## 📌 Project Overview

The Movie Recommendation System is a content-based recommendation application designed to help users find movies they may enjoy.

It analyzes movie information such as titles, genres, keywords, and descriptions to identify similarities between movies and generate recommendations.

The application uses a Streamlit frontend and FastAPI backend, with TMDB API integration for movie information.

## ✨ Features

- **Movie Recommendations:** Get recommendations based on movie similarity.
- **Content-Based Filtering:** Uses TF-IDF Vectorization and Cosine Similarity.
- **Genre-Based Recommendations:** Discover movies based on genres.
- **Movie Search:** Search for movies by title or keywords.
- **Movie Details:** View movie information, ratings, release dates, and descriptions.
- **TMDB Integration:** Fetch movie information and posters using The Movie Database API.
- **Interactive Interface:** Simple and user-friendly Streamlit application.

## 🛠️ Technologies Used

| Category             | Technologies                      |
| -------------------- | --------------------------------- |
| Programming Language | Python                            |
| Machine Learning     | Scikit-learn                      |
| NLP                  | TF-IDF Vectorization              |
| Similarity           | Cosine Similarity                 |
| Frontend             | Streamlit                         |
| Backend              | FastAPI                           |
| API Integration      | TMDB API                          |
| Data Processing      | Pandas, NumPy                     |
| Deployment           | Streamlit Community Cloud, Render |

## ⚙️ Machine Learning Approach

This project uses a **Content-Based Filtering** approach.

1. Collect and preprocess movie information.
2. Combine relevant movie features into text data.
3. Apply TF-IDF Vectorization to convert text into numerical vectors.
4. Calculate movie similarity using Cosine Similarity.
5. Recommend movies with the highest similarity scores.

## 📂 Project Structure

```text
Movie-Recommendation-System/
│
├── app.py                  # Streamlit frontend
├── main.py                 # FastAPI backend
├── requirements.txt        # Project dependencies
├── .python-version         # Python version configuration
│
├── df.pkl                  # Movie dataset
├── indices.pkl             # Movie index mapping
├── tfidf_matrix.pkl        # TF-IDF feature matrix
├── tfidf.pkl               # TF-IDF vectorizer
│
└── README.md               # Project documentation
```

## 💻 Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/NileshMali25/Movie-Recommendation-System.git
```

### 2. Navigate to the Project Directory

```bash
cd Movie-Recommendation-System
```

### 3. Create a Virtual Environment

```bash
python -m venv .venv
```

### 4. Activate the Environment

**Windows PowerShell:**

```powershell
.\.venv\Scripts\Activate.ps1
```

### 5. Install Dependencies

```bash
pip install -r requirements.txt
```

### 6. Configure TMDB API Key

Create a `.env` file in the project root directory:

```env
TMDB_API_KEY=your_tmdb_api_key
```

Replace `your_tmdb_api_key` with your own TMDB API key.

### 7. Run the FastAPI Backend

```bash
python -m uvicorn main:app --reload --port 8000
```

### 8. Run the Streamlit Frontend

Open another terminal and execute:

```bash
streamlit run app.py
```

## 🔑 API Integration

This project uses the [**TMDB API**](https://developer.themoviedb.org/docs) to retrieve movie-related information, including posters, ratings, descriptions, and release dates.

## 🎯 Learning Outcomes

- Understanding content-based recommendation systems.
- Implementing TF-IDF Vectorization.
- Applying Cosine Similarity for movie recommendations.
- Integrating external APIs into Python applications.
- Building frontend applications using Streamlit.
- Developing REST APIs using FastAPI.
- Deploying machine learning applications.

##

---

⭐ If you find this project interesting, consider giving it a star!
