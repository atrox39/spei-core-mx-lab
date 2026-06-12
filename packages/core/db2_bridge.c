#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <windows.h>
#include <sql.h>
#include <sqlext.h>

void execute_db2_transaction(char *clabe, char *amount_cents_txt, char *response_out)
{
  SQLHENV env;
  SQLHDBC dbc;
  SQLHSTMT stmt;
  SQLRETURN ret;

  char *conn_str = "DRIVER={IBM DB2 ODBC DRIVER - IBMDBCL1};DATABASE=BLUDB;HOSTNAME=127.0.0.1;PORT=50000;PROTOCOL=TCPIP;UID=db2inst1;PWD=PasswordBancario2026;";
  char out_conn_str[255];
  SQLSMALLINT out_conn_str_len;

  SQLAllocHandle(SQL_HANDLE_ENV, SQL_NULL_HANDLE, &env);
  SQLSetEnvAttr(env, SQL_ATTR_ODBC_VERSION, (void *)SQL_OV_ODBC3, 0);
  SQLAllocHandle(SQL_HANDLE_DBC, env, &dbc);

  ret = SQLDriverConnect(dbc, NULL, (SQLCHAR *)conn_str, SQL_NTS, (SQLCHAR *)out_conn_str, sizeof(out_conn_str), &out_conn_str_len, SQL_DRIVER_NOPROMPT);

  if (ret != SQL_SUCCESS && ret != SQL_SUCCESS_WITH_INFO)
  {
    strcpy(response_out, "ERR:DB2_CONNECTION_FAILED");
    return;
  }

  double amount = atof(amount_cents_txt) / 100.0;
  double current_balance = 0.0;

  SQLAllocHandle(SQL_HANDLE_STMT, dbc, &stmt);

  char query_select[256];
  sprintf(query_select, "SELECT SALDO FROM CUENTAS_SPEI WHERE CLABE = '%.18s'", clabe);
  SQLExecDirect(stmt, (SQLCHAR *)query_select, SQL_NTS);

  if (SQLFetch(stmt) == SQL_SUCCESS)
  {
    SQLGetData(stmt, 1, SQL_C_DOUBLE, &current_balance, 0, NULL);
  }
  else
  {
    strcpy(response_out, "H2:ORIGIN_ACCOUNT_NOT_FOUND");
    SQLFreeHandle(SQL_HANDLE_STMT, stmt);
    SQLDisconnect(dbc);
    return;
  }
  SQLFreeHandle(SQL_HANDLE_STMT, stmt);

  if (amount > 500000.00)
  {
    strcpy(response_out, "05:AML_REJECTED");
  }
  else if (current_balance >= amount)
  {
    current_balance = current_balance - amount;

    SQLAllocHandle(SQL_HANDLE_STMT, dbc, &stmt);
    char query_update[256];
    sprintf(query_update, "UPDATE CUENTAS_SPEI SET SALDO = %f WHERE CLABE = '%.18s'", current_balance, clabe);
    SQLExecDirect(stmt, (SQLCHAR *)query_update, SQL_NTS);
    SQLFreeHandle(SQL_HANDLE_STMT, stmt);

    int balance_cents = (int)(current_balance * 100);
    sprintf(response_out, "00:SUCCESS:%010d", balance_cents);
  }
  else
  {
    int balance_cents = (int)(current_balance * 100);
    sprintf(response_out, "H1:INSUFFICIENT_FUNDS:%010d", balance_cents);
  }

  SQLDisconnect(dbc);
  SQLFreeHandle(SQL_HANDLE_DBC, dbc);
  SQLFreeHandle(SQL_HANDLE_ENV, env);
}
