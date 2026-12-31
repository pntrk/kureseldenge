package com.example.game

import androidx.lifecycle.ViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

sealed interface GameHostUiState {
  data object Loading : GameHostUiState

  data object Ready : GameHostUiState

  data class Error(val detail: String?) : GameHostUiState
}

data class GameHostState(
  val uiState: GameHostUiState = GameHostUiState.Loading,
  val reloadEpoch: Int = 0,
)

class GameHostViewModel : ViewModel() {
  private val _state = MutableStateFlow(GameHostState())
  val state: StateFlow<GameHostState> = _state.asStateFlow()

  fun onGamePageLoaded() {
    _state.update { current ->
      if (current.uiState is GameHostUiState.Error) current
      else current.copy(uiState = GameHostUiState.Ready)
    }
  }

  fun onGameError(detail: String?) {
    _state.update { it.copy(uiState = GameHostUiState.Error(detail)) }
  }

  fun retryLoad() {
    _state.update { current ->
      GameHostState(
        uiState = GameHostUiState.Loading,
        reloadEpoch = current.reloadEpoch + 1,
      )
    }
  }
}
